import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  AiEditorSuggestion,
  AiProviderOption,
  AiSettingsInput,
  AiSettingsView,
  AuthoringProvider,
  AuthoringWorkspace,
} from "@/modules/authoring/domain/authoring.types";
import { assertLocalMode } from "@/modules/authoring/infrastructure/authoring-local-mode.server";
import { inspectOllama } from "@/modules/authoring/infrastructure/ollama-models.server";
import {
  novelOsAppRoot,
  readJsonFile,
  relativeWorkspacePath,
  resolveWorkspaceProject,
  safeWorkspacePath,
  writeJsonAtomic,
  writeTextAtomic,
} from "@/shared/server/project-workspace";

import { resetDraftFromRawServer } from "@/modules/authoring/infrastructure/content-versions.server";
import { draftChapterRegistryRowServer } from "@/modules/studio/infrastructure/chapter-registry.server";

const execFileAsync = promisify(execFile);

function pad3(chapter: number) {
  return String(chapter).padStart(3, "0");
}

function pad5(chapter: number) {
  return String(chapter).padStart(5, "0");
}

function slugVietnamese(value: string) {
  return String(value || "chuong-moi")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, (match) => (match === "Đ" ? "D" : "d"))
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-") || "chuong-moi";
}

function countWords(text: string) {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

function syncChapterHeading(content: string, chapter: number, title: string) {
  const normalized = content.normalize("NFC");
  const expected = `# Chương ${pad3(chapter)} - ${title}`;
  const heading = /^#\s+Chương\s+\d+[^\n]*$/imu;
  if (heading.test(normalized)) return normalized.replace(heading, expected);
  return `${expected}\n\n${normalized.trimStart()}`.trimEnd() + "\n";
}

export async function runEngine(projectId: string, args: string[], timeout = 180_000, signal?: AbortSignal) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const cli = path.join(novelOsAppRoot(), "engine", "cli.mjs");
  const result = await execFileAsync(process.execPath, [cli, ...args], {
    cwd: root,
    env: {
      ...process.env,
      NOVEL_OS_ROOT: root,
      NOVEL_OS_PROJECT_ID: project.id,
      NOVEL_OS_APP_ROOT: novelOsAppRoot(),
    },
    timeout,
    maxBuffer: 30 * 1024 * 1024,
    ...(signal ? { signal } : {}),
  });
  const stdout = String(result.stdout || "").trim();
  try {
    return stdout ? JSON.parse(stdout) : null;
  } catch {
    return stdout;
  }
}

async function nextChapterState(projectId: string, requestedChapter?: number) {
  // Mở/đổi chương là read path. Không chạy engine sync ngầm; user/Codex có flow sync riêng.
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const current = await readJsonFile<Record<string, unknown>>(path.join(runtime, "state", "narrative", "current-state.json"), {});
  const storyMap = await readJsonFile<{ chapterCards?: Array<Record<string, unknown>> }>(path.join(runtime, "state", "development", "story-map.json"), {});
  const defaultChapter = Number(current.lastCompletedChapter ?? 0) + 1;
  const chapter = Number.isFinite(Number(requestedChapter)) && Number(requestedChapter) > 0 ? Math.trunc(Number(requestedChapter)) : defaultChapter;
  const draftCard = await draftChapterRegistryRowServer(projectId, chapter);
  const sourceCard = (storyMap.chapterCards ?? []).find((row) => Number(row.chapter) === chapter) ?? null;
  const key = `chapter-${String(chapter).padStart(4, "0")}`;
  const approvedPlan = await readJsonFile<Record<string, unknown> | null>(path.join(runtime, "plans", "chapters", `${key}.approved.json`), null);
  const proposalPlan = await readJsonFile<Record<string, unknown> | null>(path.join(runtime, "plans", "chapters", `${key}.proposal.json`), null);

  // Chapter-list/plan là planning aid. Có row thì dùng làm context mạnh hơn; không có vẫn mở freeform draft.
  const plan = draftCard ? {
    ...(sourceCard ?? {}),
    ...(approvedPlan ?? {}),
    ...draftCard,
    title: String(draftCard.title || (approvedPlan as any)?.title || (sourceCard as any)?.title || `Chương ${chapter}`),
    purpose: draftCard.summary || (approvedPlan as any)?.purpose || (sourceCard as any)?.summary || "",
  } : approvedPlan ?? proposalPlan ?? sourceCard;
  const planStatus = draftCard
    ? "canonical"
    : approvedPlan
      ? "approved"
      : proposalPlan
        ? "proposal"
        : sourceCard
          ? "canonical"
          : "missing";
  return {
    project,
    root,
    runtime,
    chapter,
    title: String(plan?.title || `Chương ${chapter}`),
    planStatus: planStatus as AuthoringWorkspace["planStatus"],
    registryCard: draftCard,
    plan,
  };
}

async function findChapterFile(root: string, relativeDir: string, chapter: number) {
  const dir = path.join(root, relativeDir);
  if (!fs.existsSync(dir)) return null;
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const patterns = [
    new RegExp(`Chuong-${chapter}(?:-|_|\\.)`, "i"),
    new RegExp(`Chuong-0*${chapter}(?:-|_|\\.)`, "i"),
    new RegExp(`chapter[-_]?0*${chapter}(?:-|_|\\.)`, "i"),
  ];
  const match = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
    .filter((entry) => patterns.some((pattern) => pattern.test(entry.name)))
    .sort((a, b) => {
      const segmentOf = (name: string) => Number(name.match(/(?:--|-)(\d{2,3})\.md$/i)?.[1] ?? 0);
      const bySegment = segmentOf(b.name) - segmentOf(a.name);
      return bySegment || b.name.localeCompare(a.name, "vi");
    })[0];
  return match ? path.join(dir, match.name) : null;
}

export async function ensureAuthoringWorkspaceServer(projectId: string, requestedChapter?: number): Promise<AuthoringWorkspace> {
  assertLocalMode();
  const state = await nextChapterState(projectId, requestedChapter);
  // Không dùng planning state làm write permission. `missing/proposal/approved` chỉ là readiness signal.
  const manuscript = state.project.manuscriptRoot || "manuscript";
  const draftDir = path.join(manuscript, "drafts");
  const rawDir = path.join(manuscript, "raw");
  const readyDir = path.join(manuscript, "ready");
  let draftFile = await findChapterFile(state.root, draftDir, state.chapter);
  const rawFile = await findChapterFile(state.root, rawDir, state.chapter);
  const readyFile = await findChapterFile(state.root, readyDir, state.chapter);
  let sourceKind: AuthoringWorkspace["sourceKind"] = "draft";

  if (!draftFile) {
    if (rawFile) {
      const reset = await resetDraftFromRawServer(projectId, state.chapter);
      draftFile = safeWorkspacePath(state.root, reset.draftPath);
      sourceKind = "raw";
    } else {
      const fileName = `${pad5(state.chapter)}_Chuong-${state.chapter}-${slugVietnamese(state.title)}.md`;
      draftFile = safeWorkspacePath(state.root, `${draftDir}/${fileName}`);
      sourceKind = "manual";
    }
  }

  const draftExists = fs.existsSync(draftFile);
  const storedContent = draftExists ? await fsp.readFile(draftFile, "utf8") : "";
  const content = syncChapterHeading(storedContent, state.chapter, state.title);
  if (draftExists && content !== storedContent.normalize("NFC")) await writeTextAtomic(draftFile, content);
  const stat = draftExists ? await fsp.stat(draftFile) : null;
  return {
    chapter: state.chapter,
    title: state.title,
    planStatus: state.planStatus,
    draftPath: relativeWorkspacePath(state.root, draftFile),
    rawPath: rawFile ? relativeWorkspacePath(state.root, rawFile) : null,
    readyPath: readyFile ? relativeWorkspacePath(state.root, readyFile) : null,
    content,
    modifiedAt: draftExists ? stat?.mtime.toISOString() ?? null : null,
    wordCount: countWords(content),
    sourceKind,
  };
}

export async function saveAuthorDraftServer(projectId: string, draftPath: string, content: string) {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const normalized = draftPath.replaceAll("\\", "/");
  const expectedPrefix = `${project.manuscriptRoot || "manuscript"}/drafts/`;
  if (!normalized.startsWith(expectedPrefix) || !normalized.endsWith(".md")) throw new Error("Chỉ được lưu file Markdown trong manuscript/drafts.");
  const target = safeWorkspacePath(root, normalized);
  const cleanContent = content.normalize("NFC");
  const previous = fs.existsSync(target) ? (await fsp.readFile(target, "utf8")).normalize("NFC") : "";
  if (previous === cleanContent) return { ok: true, path: normalized, unchanged: true, wordCount: countWords(cleanContent) };

  if (previous) {
    const chapter = Number(path.basename(target).match(/Chuong-(\d+)/i)?.[1] ?? 0);
    const historyDir = path.join(root, project.runtimeRoot || ".novelos", "history", "chapters", `chapter-${String(chapter).padStart(4, "0")}`);
    await fsp.mkdir(historyDir, { recursive: true });
    const snapshotMetaFile = path.join(historyDir, ".snapshot-meta.json");
    const snapshotMeta = await readJsonFile<{ lastSnapshotAt?: string | null }>(snapshotMetaFile, {});
    const lastSnapshotAt = snapshotMeta.lastSnapshotAt ? Date.parse(snapshotMeta.lastSnapshotAt) : 0;
    const now = Date.now();
    if (!Number.isFinite(lastSnapshotAt) || !lastSnapshotAt || now - lastSnapshotAt >= 5 * 60_000) {
      const createdAt = new Date(now).toISOString();
      const stamp = createdAt.replace(/[:.]/g, "-");
      await writeTextAtomic(path.join(historyDir, `${stamp}.md`), previous);
      await writeJsonAtomic(snapshotMetaFile, { lastSnapshotAt: createdAt });
    }
  }
  await writeTextAtomic(target, cleanContent.endsWith("\n") ? cleanContent : `${cleanContent}\n`);
  return { ok: true, path: normalized, unchanged: false, wordCount: countWords(cleanContent), savedAt: new Date().toISOString() };
}


function authorAiRevisionId() {
  return `ai-${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function createAuthorAiRevisionServer(projectId: string, draftPath: string, content: string) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const normalized = draftPath.replaceAll("\\", "/");
  const expectedPrefix = `${project.manuscriptRoot || "manuscript"}/drafts/`;
  if (!normalized.startsWith(expectedPrefix) || !normalized.endsWith(".md")) throw new Error("INVALID_DRAFT_PATH");
  const chapter = Number(path.basename(normalized).match(/Chuong-(\d+)/i)?.[1] ?? 0);
  if (!chapter) throw new Error("DRAFT_CHAPTER_NOT_FOUND");
  const id = authorAiRevisionId();
  const dir = path.join(root, project.runtimeRoot || ".novelos", "history", "chapters", `chapter-${String(chapter).padStart(4, "0")}`, "ai-revisions", id);
  await fsp.mkdir(dir, { recursive: true });
  await writeTextAtomic(path.join(dir, "before.md"), content.normalize("NFC"));
  await writeJsonAtomic(path.join(dir, "revision.json"), {
    schemaVersion: "1.0",
    id,
    draftPath: normalized,
    chapter,
    createdAt: new Date().toISOString(),
    reason: "author-ai-edit",
  });
  return id;
}

export async function rollbackAuthorAiRevisionServer(projectId: string, draftPath: string, revisionId: string) {
  assertLocalMode();
  if (!/^ai-[A-Za-z0-9._-]+$/.test(revisionId)) throw new Error("INVALID_AI_REVISION");
  const { project, root } = await resolveWorkspaceProject(projectId);
  const normalized = draftPath.replaceAll("\\", "/");
  const chapter = Number(path.basename(normalized).match(/Chuong-(\d+)/i)?.[1] ?? 0);
  if (!chapter) throw new Error("DRAFT_CHAPTER_NOT_FOUND");
  const dir = path.join(root, project.runtimeRoot || ".novelos", "history", "chapters", `chapter-${String(chapter).padStart(4, "0")}`, "ai-revisions", revisionId);
  const meta = await readJsonFile<{ draftPath?: string } | null>(path.join(dir, "revision.json"), null);
  if (!meta?.draftPath || meta.draftPath !== normalized) throw new Error("AI_REVISION_NOT_FOUND");
  const before = await fsp.readFile(path.join(dir, "before.md"), "utf8");
  const target = safeWorkspacePath(root, normalized);
  await writeTextAtomic(target, before.endsWith("\n") ? before : `${before}\n`);
  return { ok: true, draftPath: normalized, revisionId, restoredAt: new Date().toISOString() };
}

export const activeAuthorAiRuns = new Map<string, { projectId: string; controller: AbortController }>();

export async function cancelAuthorAiServer(projectId: string, requestId: string) {
  assertLocalMode();
  if (!/^[A-Za-z0-9._:-]{8,200}$/.test(requestId)) throw new Error("INVALID_AI_REQUEST_ID");
  const active = activeAuthorAiRuns.get(requestId);
  if (!active || active.projectId !== projectId) return { ok: true, cancelled: false, requestId };
  active.controller.abort(new Error("AI_RUN_CANCELLED"));
  return { ok: true, cancelled: true, requestId };
}

export function providerLabel(provider: AuthoringProvider) {
  return provider === "openai" ? "GPT / OpenAI" : provider === "anthropic" ? "Claude / Anthropic" : "Ollama local";
}

export async function authoringConfig(projectId: string) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const configFile = path.join(runtime, "config", "novel-os.json");
  const config = await readJsonFile<Record<string, any>>(configFile, {});
  return { root, runtime, configFile, config };
}

export async function getAiSettingsServer(projectId: string): Promise<AiSettingsView> {
  assertLocalMode();
  const { config } = await authoringConfig(projectId);
  const defaultProvider = String(config.ai?.defaultProvider ?? "ollama") as AuthoringProvider;
  const ollama = config.ai?.providers?.ollama ?? {};
  const openai = config.ai?.providers?.openai ?? {};
  const anthropic = config.ai?.providers?.anthropic ?? {};
  const ollamaBaseUrl = String(ollama.baseUrl ?? "http://127.0.0.1:11434");
  const ollamaModel = String(ollama.model ?? "qwen3.5:9b");
  const ollamaRuntime = await inspectOllama(ollamaBaseUrl, ollamaModel);
  const providers: AiProviderOption[] = [
    {
      id: "ollama",
      label: providerLabel("ollama"),
      configured: true,
      available: ollamaRuntime.available,
      model: ollamaModel,
      baseUrl: ollamaBaseUrl,
      ...(ollamaRuntime.error ? { error: ollamaRuntime.error } : {}),
    },
    {
      id: "openai",
      label: providerLabel("openai"),
      configured: false,
      available: false,
      model: String(openai.model ?? "gpt-5.6"),
      baseUrl: String(openai.baseUrl ?? "https://api.openai.com/v1"),
    },
    {
      id: "anthropic",
      label: providerLabel("anthropic"),
      configured: false,
      available: false,
      model: String(anthropic.model ?? "claude-sonnet-4-20250514"),
      baseUrl: String(anthropic.baseUrl ?? "https://api.anthropic.com/v1"),
    },
  ];
  return {
    defaultProvider,
    providers,
    ollama: {
      baseUrl: providers[0].baseUrl,
      model: providers[0].model,
      models: ollamaRuntime.models,
      available: ollamaRuntime.available,
      modelInstalled: ollamaRuntime.modelInstalled,
      ...(ollamaRuntime.error ? { error: ollamaRuntime.error } : {}),
    },
    openai: { model: providers[1].model },
    anthropic: { model: providers[2].model },
  };
}

export async function saveAiSettingsServer(projectId: string, input: AiSettingsInput) {
  assertLocalMode();
  const state = await authoringConfig(projectId);
  const config = {
    ...state.config,
    ai: {
      ...(state.config.ai ?? {}),
      defaultProvider: input.defaultProvider,
      providers: {
        ...(state.config.ai?.providers ?? {}),
        ollama: {
          ...(state.config.ai?.providers?.ollama ?? {}),
          baseUrl: input.ollama.baseUrl,
          model: input.ollama.model,
        },
        openai: {
          ...(state.config.ai?.providers?.openai ?? {}),
          baseUrl: "https://api.openai.com/v1",
          model: input.openai.model,
        },
        anthropic: {
          ...(state.config.ai?.providers?.anthropic ?? {}),
          baseUrl: "https://api.anthropic.com/v1",
          model: input.anthropic.model,
        },
      },
    },
  };
  await writeJsonAtomic(state.configFile, config);
  return getAiSettingsServer(projectId);
}
