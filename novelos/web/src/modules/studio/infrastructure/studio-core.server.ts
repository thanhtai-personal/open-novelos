import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { execFile, spawn, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import type {
  FilePreview,
  JsonObject,
  JsonValue,
  NovelProject,
  ProjectDashboard,
  ProjectFileEntry,
  RawChapter,
  StudioSettingsInput,
} from "@/modules/studio/domain/studio.types";
const execFileAsync = promisify(execFile);
import { appRoot, assertLocalMode, isLocalMode, readJson, toJsonObject, toJsonObjectArray, toJsonValue, writeJsonAtomic } from "@/modules/studio/infrastructure/studio-server.utils";

const MAX_READ_BYTES = 2 * 1024 * 1024;
const DERIVED_META = "state/derived/meta.json";

type EngineRunResult = { data: JsonValue; stdout: string; stderr: string };

async function registry() {
  return readJson<{ defaultProjectId: string; projects: NovelProject[] }>(
    path.join(appRoot(), "config", "projects.json"),
    { defaultProjectId: "", projects: [] },
  );
}

export async function listProjectsServer() {
  if (!isLocalMode()) return [];
  const data = await registry();
  return Promise.all(data.projects.map(async (project) => {
    const resolvedRoot = path.resolve(appRoot(), project.root);
    const [manifest, sync] = await Promise.all([
      readJson<{ workspaceId?: string }>(path.join(resolvedRoot, "novelos.json"), {}),
      readJson<{ remoteProjectId?: string }>(path.join(resolvedRoot, ".novelos", "sync.json"), {}),
    ]);
    return {
      ...project,
      resolvedRoot,
      isDefault: project.id === data.defaultProjectId,
      workspaceId: manifest.workspaceId,
      remoteProjectId: sync.remoteProjectId,
    };
  }));
}

export async function resolveProject(projectId: string) {
  const data = await registry();
  const project = data.projects.find((row) => row.id === projectId);
  if (!project) throw new Error(`PROJECT_NOT_FOUND: ${projectId}`);
  const root = path.resolve(appRoot(), project.root);
  if (!fs.existsSync(root)) throw new Error(`PROJECT_ROOT_NOT_FOUND: ${root}`);
  return { project, root };
}

export function safeProjectPath(root: string, relativePath: string) {
  const normalized = String(relativePath || "").replaceAll("\\", "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) throw new Error("INVALID_PATH");
  const target = path.resolve(root, normalized);
  const prefix = `${root}${path.sep}`;
  if (target !== root && !target.startsWith(prefix)) throw new Error("PATH_OUTSIDE_PROJECT");
  return target;
}

export async function listRawChapters(root: string, manuscriptRoot: string): Promise<RawChapter[]> {
  const dir = path.join(root, manuscriptRoot, "raw");
  if (!fs.existsSync(dir)) return [];
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const rows: RawChapter[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== ".md" || entry.name.toLowerCase() === "readme.md") continue;
    const file = path.join(dir, entry.name);
    const stat = await fsp.stat(file);
    const match = entry.name.match(/(?:Chuong-|chapter[-_]?)(\d+)/i);
    rows.push({
      path: path.relative(root, file).split(path.sep).join("/"),
      name: entry.name,
      chapter: match ? Number(match[1]) : null,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  }
  return rows.sort((a, b) => (b.chapter ?? 0) - (a.chapter ?? 0) || b.modifiedAt.localeCompare(a.modifiedAt));
}

export async function listProjectFiles(root: string, relativeDir: string, extensions = new Set([".md", ".json", ".patch"])): Promise<ProjectFileEntry[]> {
  const dir = path.join(root, relativeDir);
  if (!fs.existsSync(dir)) return [];
  const rows: ProjectFileEntry[] = [];
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop()!;
    for (const entry of await fsp.readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) { stack.push(full); continue; }
      if (!extensions.has(path.extname(entry.name).toLowerCase()) || entry.name === ".gitkeep" || entry.name.toLowerCase() === "readme.md") continue;
      const stat = await fsp.stat(full);
      rows.push({
        path: path.relative(root, full).split(path.sep).join("/"),
        name: entry.name,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        category: relativeDir,
      });
    }
  }
  return rows.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export async function listJobs(root: string): Promise<JsonObject[]> {
  const rows: JsonObject[] = [];
  for (const status of ["pending", "running", "completed", "failed"]) {
    const dir = path.join(root, ".novelos", "jobs", status);
    if (!fs.existsSync(dir)) continue;
    for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const job = await readJson<Record<string, unknown> | null>(path.join(dir, entry.name), null);
      if (job) rows.push(toJsonObject({ ...job, _status: status }));
    }
  }
  return rows.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))).slice(0, 50);
}

let codexStatusCache: { value: { available: boolean; version: string }; at: number } | null = null;

export function codexStatus() {
  const now = Date.now();
  if (codexStatusCache && now - codexStatusCache.at < 30_000) return codexStatusCache.value;
  let value: { available: boolean; version: string };
  try {
    const result = spawnSync("codex", ["--version"], { encoding: "utf8", timeout: 5000 });
    value = { available: result.status === 0, version: String(result.stdout || result.stderr || "").trim() };
  } catch {
    value = { available: false, version: "" };
  }
  codexStatusCache = { value, at: now };
  return value;
}

export async function ollamaStatus(config: Record<string, any> | null, runtime: string, providerOverride?: string) {
  const selected = String(providerOverride ?? config?.ai?.defaultProvider ?? "ollama");
  if (selected === "openai" || selected === "anthropic") {
    const row = config?.ai?.providers?.[selected] ?? {};
    const model = String(row.model || (selected === "openai" ? "gpt-5.6" : "claude-sonnet-4-20250514"));
    const baseUrl = String(row.baseUrl || (selected === "openai" ? "https://api.openai.com/v1" : "https://api.anthropic.com/v1"));
    return {
      provider: selected,
      available: false,
      configured: false,
      baseUrl,
      model,
      modelInstalled: false,
      models: [model],
      latencyMs: 0,
      error: "API key của provider remote được giữ tạm trong sessionStorage của tab trình duyệt và chỉ gửi theo từng tác vụ.",
    };
  }
  const provider = config?.ai?.providers?.ollama ?? {};
  const baseUrl = String(provider.baseUrl || "http://127.0.0.1:11434").replace(/\/$/, "");
  const model = String(provider.model || "qwen3.5:9b");
  const startedAt = performance.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), 4000);
    const response = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json() as { models?: Array<{ name?: string }> };
    const models = (payload.models ?? []).map((row) => row.name || "").filter(Boolean);
    const modelInstalled = models.includes(model) || models.some((name) => name.split(":")[0] === model.split(":")[0]);
    return { provider: "ollama", available: true, baseUrl, model, modelInstalled, models, latencyMs: Math.max(0, Math.round(performance.now() - startedAt)) };
  } catch (error) {
    return { provider: "ollama", available: false, baseUrl, model, modelInstalled: false, models: [], latencyMs: Math.max(0, Math.round(performance.now() - startedAt)), error: error instanceof Error ? error.message : "Không kết nối được Ollama" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runEngine(projectId: string, args: string[], timeout = 120_000): Promise<EngineRunResult> {
  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  const cli = path.join(appRoot(), "engine", "cli.mjs");
  const result = await execFileAsync(process.execPath, [cli, ...args], {
    cwd: root,
    env: {
      ...process.env,
      NOVEL_OS_ROOT: root,
      NOVEL_OS_PROJECT_ID: project.id,
      NOVEL_OS_APP_ROOT: appRoot(),
    },
    timeout,
    maxBuffer: 30 * 1024 * 1024,
  });
  const stdout = String(result.stdout || "").trim();
  let data: unknown = stdout;
  if (stdout) {
    try { data = JSON.parse(stdout); } catch { /* giữ text cho command chẩn đoán */ }
  }
  return { data: toJsonValue(data), stdout, stderr: String(result.stderr || "") };
}

export async function runEngineWithCredential(
  projectId: string,
  args: string[],
  provider: string | undefined,
  apiKey: string,
  timeout = 120_000,
) {
  const selected = provider && ["ollama", "openai", "anthropic"].includes(provider) ? provider : undefined;
  const commandArgs = [...args, ...(selected ? ["--provider", selected] : [])];
  if (!selected || selected === "ollama") return runEngine(projectId, commandArgs, timeout);
  if (!apiKey.trim()) throw new Error(`Chưa có API key ${selected === "openai" ? "OpenAI" : "Anthropic"} trong sessionStorage của tab trình duyệt.`);

  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  const cli = path.join(appRoot(), "engine", "cli.mjs");
  return await new Promise<EngineRunResult>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...commandArgs, "--credential-stdin"], {
      cwd: root,
      env: {
        ...process.env,
        NOVEL_OS_ROOT: root,
        NOVEL_OS_PROJECT_ID: project.id,
        NOVEL_OS_APP_ROOT: appRoot(),
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`AI task timeout sau ${timeout}ms.`));
    }, timeout);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 30 * 1024 * 1024) child.kill();
    });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("close", (code) => {
      clearTimeout(timer);
      const cleanStdout = stdout.trim();
      if (code !== 0) {
        let message = stderr.trim() || cleanStdout || `NovelOS engine thoát với mã ${code}.`;
        try {
          const parsed = JSON.parse(stderr.trim());
          message = parsed?.error?.message || message;
        } catch { /* giữ message text */ }
        reject(new Error(message));
        return;
      }
      let data: unknown = cleanStdout;
      if (cleanStdout) {
        try { data = JSON.parse(cleanStdout); } catch { /* giữ text */ }
      }
      resolve({ data: toJsonValue(data), stdout: cleanStdout, stderr });
    });
    child.stdin.end(JSON.stringify({ provider: selected, apiKey }));
  });
}

type SyncPayload = {
  ok?: boolean;
  knowledgeVersion?: string | null;
  changedFiles?: Array<{ path: string; change: string }>;
  sourceIndexFileCount?: number;
  runtimeReconciliation?: {
    narrativeAction?: string;
    maxPlannedChapter?: number;
    activeTask?: { taskId?: string; status?: string } | null;
  };
};

export async function preflightProjectServer(projectId: string, force = false) {
  assertLocalMode();
  const syncResult = await runEngine(projectId, ["sync", ...(force ? ["--force"] : [])], 180_000);
  const syncData = (syncResult.data && typeof syncResult.data === "object" ? syncResult.data : {}) as SyncPayload;
  const { project, root } = await resolveProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const knowledgeVersion = syncData.knowledgeVersion ?? null;
  const derivedMetaFile = path.join(runtime, DERIVED_META);
  const derivedMeta = await readJson<{ knowledgeVersion?: string | null; generatedAt?: string | null }>(derivedMetaFile, {});
  const requiredDerivedFiles = [path.join(runtime,"state","characters","characters.json"),path.join(runtime,"state","timeline","timeline.json")];
  const missingDerived = requiredDerivedFiles.some((file)=>!fs.existsSync(file));
  const derivedStale = missingDerived || derivedMeta.knowledgeVersion !== knowledgeVersion;
  // Không tự sync timeline/nhân vật khi mở page hay sync source: các tác vụ này có thể tốn token.
  return {
    knowledgeVersion,
    changedFiles: Array.isArray(syncData.changedFiles) ? syncData.changedFiles : [],
    derivedRefreshed: false,
    derivedGeneratedAt: derivedMeta.generatedAt ?? null,
    derivedStale,
    sourceIndexFileCount: Number(syncData.sourceIndexFileCount ?? 0),
    runtimeReconciliation: syncData.runtimeReconciliation ?? null,
  };
}

export async function readPreflightSnapshot(projectId: string) {
  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const [knowledge, derivedMeta] = await Promise.all([
    readJson<{ version?: string | null; changedFiles?: Array<{ path: string; change: string }> }>(path.join(runtime, "state", "knowledge", "manifest.json"), {}),
    readJson<{ knowledgeVersion?: string | null; generatedAt?: string | null }>(path.join(runtime, DERIVED_META), {}),
  ]);
  const knowledgeVersion = knowledge.version ?? null;
  const requiredDerivedFiles = [
    path.join(runtime, "state", "characters", "characters.json"),
    path.join(runtime, "state", "timeline", "timeline.json"),
  ];
  const missingDerived = requiredDerivedFiles.some((file) => !fs.existsSync(file));
  return {
    knowledgeVersion,
    changedFiles: Array.isArray(knowledge.changedFiles) ? knowledge.changedFiles : [],
    derivedRefreshed: false,
    derivedGeneratedAt: derivedMeta.generatedAt ?? null,
    derivedStale: missingDerived || derivedMeta.knowledgeVersion !== knowledgeVersion,
  };
}
