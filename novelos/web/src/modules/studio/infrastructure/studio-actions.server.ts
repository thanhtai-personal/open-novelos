import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { FilePreview, StudioSettingsInput } from "@/modules/studio/domain/studio.types";
import type { AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { selectedProviderConfig, providerVietnameseText } from "@/modules/authoring/infrastructure/authoring-ai-provider.server";
import { assertLocalMode, readJson, writeJsonAtomic } from "@/modules/studio/infrastructure/studio-server.utils";
import { ollamaStatus, preflightProjectServer, resolveProject, runEngine, runEngineWithCredential, safeProjectPath } from "@/modules/studio/infrastructure/studio-core.server";

const MAX_READ_BYTES = 2 * 1024 * 1024;

export async function syncProjectServer(projectId: string, force = false) {
  return preflightProjectServer(projectId, force);
}


export async function runStoryDoctorServer(projectId: string, fix = false) {
  await resolveProject(projectId);
  return runEngine(projectId, ["doctor", ...(fix ? ["--fix"] : [])], 240_000);
}

export async function runSemanticAuditServer(projectId: string, from?: number, to?: number, ai = false) {
  await resolveProject(projectId);
  const args = ["semantic-audit"];
  if (from) args.push("--from", String(from));
  if (to) args.push("--to", String(to));
  if (ai) args.push("--ai");
  return runEngine(projectId, args, ai ? 15 * 60_000 : 240_000);
}

export async function runStyleAuditServer(projectId: string, source = "drafts", from?: number, to?: number) {
  await resolveProject(projectId);
  const args = ["style", "audit", "--source", source];
  if (from) args.push("--from", String(from));
  if (to) args.push("--to", String(to));
  return runEngine(projectId, args, 240_000);
}

export async function approveNarrativeRebaseServer(projectId: string, reason: string) {
  await resolveProject(projectId);
  return runEngine(projectId, ["state", "rebase", "--approved", "--reason", reason], 240_000);
}

export async function prepareChapterPlanServer(projectId: string, chapter: number, instruction = "", provider?: string, apiKey = "") {
  await preflightProjectServer(projectId, false);
  const args = ["chapter", "plan", "--chapter", `chapter-${String(chapter).padStart(4, "0")}`];
  if (instruction.trim()) args.push("--instruction", instruction.trim());
  return runEngineWithCredential(projectId, args, provider, apiKey, 10 * 60_000);
}

export async function approveChapterPlanServer(projectId: string, chapter: number) {
  await preflightProjectServer(projectId, false);
  return runEngine(projectId, ["chapter", "approve-plan", "--chapter", `chapter-${String(chapter).padStart(4, "0")}`], 120_000);
}

export async function approveChapterServer(projectId: string, chapter: number, provider?: string, apiKey = "") {
  await preflightProjectServer(projectId, false);
  return runEngineWithCredential(projectId, ["chapter", "approve", "--chapter", `chapter-${String(chapter).padStart(4, "0")}`], provider, apiKey, 10 * 60_000);
}

export async function writeNextChapterServer(projectId: string, instruction = "", provider?: string, apiKey = "") {
  await preflightProjectServer(projectId, false);
  const args = ["chapter", "write"];
  if (instruction.trim()) args.push("--instruction", instruction.trim());
  return runEngineWithCredential(projectId, args, provider, apiKey, 15 * 60_000);
}

export async function readProjectFileServer(projectId: string, relativePath: string): Promise<FilePreview> {
  assertLocalMode();
  const { root } = await resolveProject(projectId);
  const target = safeProjectPath(root, relativePath);
  const stat = await fsp.stat(target);
  if (!stat.isFile()) throw new Error("NOT_A_FILE");
  if (stat.size > MAX_READ_BYTES) throw new Error("FILE_TOO_LARGE");
  return {
    path: path.relative(root, target).split(path.sep).join("/"),
    content: await fsp.readFile(target, "utf8"),
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
}

export async function createCodexJobServer(projectId: string, title: string, prompt: string) {
  await preflightProjectServer(projectId, false);
  const cleanPrompt = prompt.trim();
  if (!cleanPrompt) throw new Error("CODEX_JOB_PROMPT_REQUIRED");
  const guardedPrompt = `[NOVELOS SOURCE STRUCTURE GATE]\n- Source-first. Giữ đúng owner root và cấu trúc mà NovelOS parse được.\n- Chapter list mới: bảng Chương | Tiêu đề | POV / trường cảnh | Diễn biến...\n- Chi tiết chương: heading ## Chương N — Tên + các field POV/Tóm tắt/Điểm kết/Ràng buộc.\n- Không xóa source chỉ vì parser không đọc được; dữ liệu sai phải hiện trong health/quarantine.\n- Sau khi sửa source, chạy npm run novel -- health; không hoàn tất nếu task tạo thêm quarantined artifact.\n- Xem bộ tài liệu chuẩn tại novelos/docs/system/ nếu cần contract đầy đủ.\n\n[YÊU CẦU TÁC GIẢ]\n${cleanPrompt}`;
  return runEngine(projectId, ["job", "create", "--type", "author-task", "--title", title.trim() || "Tác vụ Codex của NovelOS", "--prompt", guardedPrompt], 60_000);
}

export async function runCodexJobServer(projectId: string, jobId: string) {
  if (!/^[A-Za-z0-9._-]+$/.test(jobId)) throw new Error("INVALID_JOB_ID");
  await preflightProjectServer(projectId, false);
  const result = await runEngine(projectId, ["job", "run", "--id", jobId], 15 * 60_000);
  const health = await runEngine(projectId, ["health"], 240_000);
  return { ...result, structureHealth: health };
}

export async function syncCharacterStateServer(projectId: string, name: string, provider?: string, apiKey = "") {
  assertLocalMode();
  await preflightProjectServer(projectId, false);
  // Sync một nhân vật không được đánh dấu toàn bộ derived state là đã đồng bộ.
  return runEngineWithCredential(projectId, ["derived", "character-sync", "--name", name], provider, apiKey, 10 * 60_000);
}

export async function syncTimelineStateServer(projectId: string, provider?: string, apiKey = "") {
  assertLocalMode();
  await preflightProjectServer(projectId, false);
  // Timeline là tác vụ độc lập; không làm mới meta chung của character state.
  return runEngineWithCredential(projectId, ["derived", "timeline-sync"], provider, apiKey, 30 * 60_000);
}

function normalizeOllamaUrl(value: string) {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error("OLLAMA_URL_INVALID");
  return url.toString().replace(/\/$/, "");
}

function normalizePublicWebsiteUrl(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("PUBLIC_WEBSITE_URL_INVALID");
  return url.toString();
}

export async function updateProjectSettingsServer(projectId: string, settings: StudioSettingsInput) {
  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const configFile = path.join(runtime, "config", "novel-os.json");
  const config = await readJson<Record<string, any>>(configFile, {});
  const baseUrl = normalizeOllamaUrl(settings.ollama.baseUrl);
  const model = settings.ollama.model.trim();
  if (!model) throw new Error("OLLAMA_MODEL_REQUIRED");

  config.ai = config.ai ?? {};
  config.ai.defaultProvider = config.ai.defaultProvider ?? "ollama";
  config.ai.providers = config.ai.providers ?? {};
  config.ai.providers.ollama = {
    ...(config.ai.providers.ollama ?? {}),
    baseUrl,
    model,
    temperature: settings.ollama.temperature,
    numCtx: settings.ollama.numCtx,
    timeoutMs: settings.ollama.timeoutMs,
    autoCritique: settings.ollama.autoCritique,
    maxRevisionPasses: settings.ollama.maxRevisionPasses,
  };
  config.writingRuntime = {
    ...(config.writingRuntime ?? {}),
    requireScenePlan: settings.writing.requireScenePlan,
    requireWritingEval: settings.writing.requireWritingEval,
    // Kept in the config for backwards compatibility, but never used as a
    // write gate. Authors can always continue and decide how to respond to
    // quality warnings themselves.
    blockOnCriticalFail: false,
    criticalDimensions: [...new Set(settings.writing.criticalDimensions)],
  };
  config.writingProfile = {
    ...(config.writingProfile ?? {}),
    language: settings.writingProfile.language.trim() || "vi",
    primaryGenre: settings.writingProfile.primaryGenre.trim().toLowerCase(),
    secondaryGenres: [...new Set(settings.writingProfile.secondaryGenres.map((value) => value.trim().toLowerCase()).filter(Boolean))].slice(0, 6),
    styleProfile: [...new Set(settings.writingProfile.styleProfile.map((value) => value.trim().toLowerCase()).filter(Boolean))].slice(0, 8),
    register: settings.writingProfile.register.trim().toLowerCase() || "neutral",
    classicalLevel: Math.max(0, Math.min(5, Math.round(settings.writingProfile.classicalLevel))),
    hanVietLevel: settings.writingProfile.hanVietLevel.trim().toLowerCase() || "medium",
    englishUsage: settings.writingProfile.englishUsage.trim().toLowerCase() || "technical-only",
    dialogue: settings.writingProfile.dialogue.trim().toLowerCase() || "natural",
    description: settings.writingProfile.description.trim().toLowerCase() || "medium",
    proseDensity: settings.writingProfile.proseDensity.trim().toLowerCase() || "medium",
    projectGlossary: {
      preferred: [...new Set(settings.writingProfile.projectGlossary.preferred.map((value) => value.trim()).filter(Boolean))].slice(0, 200),
      protectedTerms: [...new Set(settings.writingProfile.projectGlossary.protectedTerms.map((value) => value.trim()).filter(Boolean))].slice(0, 200),
      forbidden: [...new Set(settings.writingProfile.projectGlossary.forbidden.map((value) => value.trim()).filter(Boolean))].slice(0, 200),
      allowedEnglish: [...new Set(settings.writingProfile.projectGlossary.allowedEnglish.map((value) => value.trim()).filter(Boolean))].slice(0, 200),
    },
  };
  config.publishing = {
    ...(config.publishing ?? {}),
    publicWebsiteUrl: normalizePublicWebsiteUrl(settings.publishing.publicWebsiteUrl),
  };

  await writeJsonAtomic(configFile, config);
  return { ok: true, configFile: path.relative(root, configFile).split(path.sep).join("/") };
}


export async function testOllamaServer(projectId: string) {
  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const config = await readJson<Record<string, any> | null>(path.join(runtime, "config", "novel-os.json"), null);
  return ollamaStatus(config, runtime, "ollama");
}


type IdeaMutationInput = {
  id?: string;
  title?: string;
  status?: string;
  type?: string;
  role?: string;
  creativeScope?: string;
  scope?: string;
  priority?: string;
  origin?: string;
  tags?: string;
  ownerLinks?: string;
  patternId?: string;
  motifFamilies?: string;
  storyFunctions?: string;
  pressureAxes?: string;
  retrievalKeys?: string;
  sourceWorks?: string;
  useWhen?: string;
  avoidWhen?: string;
  summary?: string;
  storyValue?: string;
  constraints?: string;
  notes?: string;
};

function pushIdeaField(args: string[], flag: string, value: string | undefined) {
  if (value === undefined) return;
  args.push(flag, value);
}

export async function listIdeasServer(projectId: string, status?: string, type?: string, role?: string, creativeScope?: string, includeArchive = false) {
  await resolveProject(projectId);
  const args = ["idea", "list"];
  if (status) args.push("--status", status);
  if (type) args.push("--type", type);
  if (role) args.push("--role", role);
  if (creativeScope) args.push("--creative-scope", creativeScope);
  args.push("--full");
  if (includeArchive) args.push("--include-archive");
  const result = await runEngine(projectId, args, 60_000);
  return result.data;
}

export async function addIdeaServer(projectId: string, input: IdeaMutationInput) {
  await resolveProject(projectId);
  const args = ["idea", "add"];
  pushIdeaField(args, "--title", input.title);
  pushIdeaField(args, "--status", input.status);
  pushIdeaField(args, "--type", input.type);
  pushIdeaField(args, "--role", input.role);
  pushIdeaField(args, "--creative-scope", input.creativeScope);
  pushIdeaField(args, "--scope", input.scope);
  pushIdeaField(args, "--priority", input.priority);
  pushIdeaField(args, "--origin", input.origin);
  pushIdeaField(args, "--tags", input.tags);
  pushIdeaField(args, "--owner-links", input.ownerLinks);
  pushIdeaField(args, "--pattern-id", input.patternId);
  pushIdeaField(args, "--motif-families", input.motifFamilies);
  pushIdeaField(args, "--story-functions", input.storyFunctions);
  pushIdeaField(args, "--pressure-axes", input.pressureAxes);
  pushIdeaField(args, "--retrieval-keys", input.retrievalKeys);
  pushIdeaField(args, "--source-works", input.sourceWorks);
  pushIdeaField(args, "--use-when", input.useWhen);
  pushIdeaField(args, "--avoid-when", input.avoidWhen);
  pushIdeaField(args, "--summary", input.summary);
  pushIdeaField(args, "--story-value", input.storyValue);
  pushIdeaField(args, "--constraints", input.constraints);
  pushIdeaField(args, "--notes", input.notes);
  const result = await runEngine(projectId, args, 60_000);
  return result.data;
}

export async function editIdeaServer(projectId: string, input: IdeaMutationInput) {
  await resolveProject(projectId);
  if (!input.id) throw new Error("IDEA_ID_REQUIRED");
  const args = ["idea", "edit", "--id", input.id];
  pushIdeaField(args, "--title", input.title);
  pushIdeaField(args, "--status", input.status);
  pushIdeaField(args, "--type", input.type);
  pushIdeaField(args, "--role", input.role);
  pushIdeaField(args, "--creative-scope", input.creativeScope);
  pushIdeaField(args, "--scope", input.scope);
  pushIdeaField(args, "--priority", input.priority);
  pushIdeaField(args, "--origin", input.origin);
  pushIdeaField(args, "--tags", input.tags);
  pushIdeaField(args, "--owner-links", input.ownerLinks);
  pushIdeaField(args, "--pattern-id", input.patternId);
  pushIdeaField(args, "--motif-families", input.motifFamilies);
  pushIdeaField(args, "--story-functions", input.storyFunctions);
  pushIdeaField(args, "--pressure-axes", input.pressureAxes);
  pushIdeaField(args, "--retrieval-keys", input.retrievalKeys);
  pushIdeaField(args, "--source-works", input.sourceWorks);
  pushIdeaField(args, "--use-when", input.useWhen);
  pushIdeaField(args, "--avoid-when", input.avoidWhen);
  pushIdeaField(args, "--summary", input.summary);
  pushIdeaField(args, "--story-value", input.storyValue);
  pushIdeaField(args, "--constraints", input.constraints);
  pushIdeaField(args, "--notes", input.notes);
  const result = await runEngine(projectId, args, 60_000);
  return result.data;
}

export async function deleteIdeaServer(projectId: string, id: string, hard = false) {
  await resolveProject(projectId);
  if (!id) throw new Error("IDEA_ID_REQUIRED");
  const args = ["idea", "delete", "--id", id];
  if (hard) args.push("--hard");
  const result = await runEngine(projectId, args, 60_000);
  return result.data;
}
