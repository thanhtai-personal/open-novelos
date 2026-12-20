import fsp from "node:fs/promises";
import path from "node:path";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { novelOsAppRoot, readJsonFile, resolveWorkspaceProject, writeJsonAtomic } from "@/shared/server/project-workspace";
import type { AiChapterJob, AiChapterJobAction, AiRequestUsage } from "@/modules/studio/domain/ai-jobs.types";
import type { JsonObject, JsonValue } from "@/modules/studio/domain/studio.types";
import { createChapterRegistryRollbackSnapshotServer, restoreChapterRegistryRollbackSnapshotServer } from "@/modules/studio/infrastructure/chapter-registry.server";
import { prepareOutlineChapterizationForAiServer } from "@/modules/studio/infrastructure/story-graph-editor.server";

const PROGRESS_PREFIX = "@@NOVEL_PROGRESS@@";
const liveChildren = new Map<string, ChildProcessWithoutNullStreams>();
const cancelledJobs = new Set<string>();

function now() { return new Date().toISOString(); }
function safeId(value: string) { return value.replace(/[^A-Za-z0-9._-]/g, "-"); }
function processAlive(pid?: number | null) {
  const value = Number(pid ?? 0);
  if (!Number.isInteger(value) || value <= 0) return false;
  try { process.kill(value, 0); return true; } catch { return false; }
}
function toJsonValue(value: unknown): JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  if (Array.isArray(value)) return value.map((item) => toJsonValue(item));
  if (typeof value === "object") {
    const out: JsonObject = {};
    for (const [key, row] of Object.entries(value as Record<string, unknown>)) {
      if (typeof row !== "undefined") out[key] = toJsonValue(row);
    }
    return out;
  }
  return null;
}

async function jobContext(projectId: string) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const jobsRoot = path.join(runtime, "runtime", "ai-jobs");
  await fsp.mkdir(jobsRoot, { recursive: true });
  return { project, root, runtime, jobsRoot };
}

async function readJob(file: string) { return readJsonFile<AiChapterJob | null>(file, null); }
async function saveJob(file: string, job: AiChapterJob) { await writeJsonAtomic(file, { ...job, updatedAt: now() }); }

function commandFor(action: AiChapterJobAction, chapter: number, instruction: string, toChapter?: number | null, anchorNodeId?: string | null, candidateId?: string | null, outlineSessionId?: string | null, ideaId?: string | null) {
  const chapterId = `chapter-${String(chapter).padStart(4, "0")}`;
  const suffix = instruction.trim() ? ["--instruction", instruction.trim()] : [];
  if (action === "chapter-list-generate") return ["chapter-list", "generate", "--from", String(chapter), "--to", String(toChapter ?? chapter), ...suffix];
  if (action === "outline-next-generate") return ["outline", "next", ...(anchorNodeId ? ["--anchor-node-id", anchorNodeId] : []), ...suffix];
  if (action === "outline-futures-generate") return ["outline", "explore", ...(anchorNodeId ? ["--anchor-node-id", anchorNodeId] : []), ...suffix];
  if (action === "outline-future-select") return ["outline", "select", ...(candidateId ? ["--candidate-id", candidateId] : []), ...(outlineSessionId ? ["--session-id", outlineSessionId] : [])];
  if (action === "outline-future-engineer") return ["outline", "engineer", ...(outlineSessionId ? ["--session-id", outlineSessionId] : [])];
  if (action === "outline-next-approve") return ["outline", "approve-next"];
  if (action === "story-workflow-outline") return ["workflow", "outline-from-idea", "--idea-id", ideaId?.trim() || "IDEA-0001", ...suffix];
  if (action === "chapter-seed") return ["chapter", "plan", "--chapter", chapterId, ...suffix];
  if (action === "chapter-write-segment") return ["chapter", "write", "--chapter", chapterId, ...suffix];
  return ["chapter", "approve", "--chapter", chapterId];
}

function actionLabel(action: AiChapterJobAction) {
  if (action === "chapter-list-generate") return "Tạo danh sách chương";
  if (action === "chapter-seed") return "Tạo card chương";
  if (action === "chapter-write-segment") return "Viết file prose";
  if (action === "outline-next-generate") return "Tạo dàn ý kế tiếp";
  if (action === "outline-futures-generate") return "Khám phá causal futures";
  if (action === "outline-future-select") return "Chọn future";
  if (action === "outline-future-engineer") return "Engineering future đã chọn";
  if (action === "outline-next-approve") return "Duyệt dàn ý kế tiếp";
  if (action === "story-workflow-outline") return "Ý tưởng → dàn ý L1/L2/L3";
  return "Duyệt & chốt chương";
}

async function parseFailure(stderr: string, stdout: string) {
  const clean = stderr.split(/\r?\n/).filter((line) => !line.startsWith(PROGRESS_PREFIX)).join("\n").trim();
  for (const candidate of [clean, stdout.trim()]) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
        if (parsed?.error) return { code: String(parsed.error.code ?? "NOVEL_OS_ERROR"), message: String(parsed.error.message ?? "AI task thất bại"), details: toJsonValue(parsed.error.details ?? null) };
    } catch { /* text fallback */ }
  }
  return { code: "AI_JOB_FAILED", message: clean || stdout.trim() || "AI task thất bại", details: null };
}

function jobFileTimestamp(name: string) {
  const value = Number(name.match(/-(\d{11,})\.json$/)?.[1] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

async function reconcileInterruptedJobs(projectId: string) {
  const { jobsRoot } = await jobContext(projectId);
  const entries = (await fsp.readdir(jobsRoot, { withFileTypes: true })).filter((entry) => entry.isFile() && entry.name.endsWith(".json"));
  for (const entry of entries) {
    const file = path.join(jobsRoot, entry.name);
    const job = await readJob(file);
    if (!job || (job.status !== "queued" && job.status !== "running")) continue;
    if (liveChildren.has(job.id)) continue;
    if (processAlive(job.pid)) continue;
    job.status = "interrupted";
    job.stage = "interrupted";
    job.recoverable = true;
    job.completedAt = now();
    job.message = "Tác vụ bị ngắt ngoài vòng đời Studio. Có thể Recover sau khi kiểm tra output trung gian.";
    job.error = { code: "AI_JOB_INTERRUPTED", message: "Process của AI job không còn chạy; trạng thái cuối chưa được Studio ghi nhận." };
    await saveJob(file, job);
  }
}

export async function listAiChapterJobsServer(projectId: string): Promise<AiChapterJob[]> {
  await reconcileInterruptedJobs(projectId);
  const { jobsRoot } = await jobContext(projectId);
  const entries = (await fsp.readdir(jobsRoot, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .sort((a, b) => jobFileTimestamp(b.name) - jobFileTimestamp(a.name) || b.name.localeCompare(a.name))
    .slice(0, 120);
  const rows = (await Promise.all(entries.map((entry) => readJob(path.join(jobsRoot, entry.name)))))
    .filter((job): job is AiChapterJob => Boolean(job));
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 80);
}

export async function startAiChapterJobServer(projectId: string, action: AiChapterJobAction, chapter: number, instruction = "", toChapter?: number | null, recoveryOf?: string | null, attempt = 1, anchorNodeId?: string | null, candidateId?: string | null, outlineSessionId?: string | null, ideaId?: string | null) {
  const ctx = await jobContext(projectId);
  const active = (await listAiChapterJobsServer(projectId)).find((job) => job.chapter === chapter && job.action === action && (job.anchorNodeId ?? null) === (anchorNodeId ?? null) && (job.candidateId ?? null) === (candidateId ?? null) && (job.outlineSessionId ?? null) === (outlineSessionId ?? null) && (job.status === "queued" || job.status === "running"));
  if (active) return active;
  if (action === "chapter-list-generate") await prepareOutlineChapterizationForAiServer(projectId);

  const id = safeId(`${action}-chapter-${String(chapter).padStart(4, "0")}-${Date.now()}`);
  const file = path.join(ctx.jobsRoot, `${id}.json`);
  const createdAt = now();
  const job: AiChapterJob = { id, projectId, action, chapter, toChapter: toChapter ?? null, anchorNodeId: anchorNodeId ?? null, candidateId: candidateId ?? null, outlineSessionId: outlineSessionId ?? null, ideaId: ideaId ?? null, instruction: instruction || null, pid: null, recoverable: false, recoveryOf: recoveryOf ?? null, recoveredBy: null, attempt, status: "queued", stage: "queued", message: `${actionLabel(action)} đã vào hàng chạy nền.`, requests: [], latestUsage: null, createdAt, startedAt: null, updatedAt: createdAt, completedAt: null, rollbackAvailable: false, rolledBackAt: null, error: null };
  if (action === "chapter-list-generate") {
    await createChapterRegistryRollbackSnapshotServer(projectId, id);
    job.rollbackAvailable = true;
    job.message = "Đã lưu snapshot Draft hiện tại. AI tạo danh sách chương đã vào hàng chạy nền.";
  }
  await saveJob(file, job);

  const cli = path.join(novelOsAppRoot(), "engine", "cli.mjs");
  const child = spawn(process.execPath, [cli, ...commandFor(action, chapter, instruction, toChapter, anchorNodeId, candidateId, outlineSessionId, ideaId)], {
    cwd: ctx.root,
    env: { ...process.env, NOVEL_OS_ROOT: ctx.root, NOVEL_OS_PROJECT_ID: ctx.project.id, NOVEL_OS_APP_ROOT: novelOsAppRoot(), NOVEL_OS_PROGRESS: "1", NOVEL_OS_AI_JOB_ID: id },
    stdio: ["pipe", "pipe", "pipe"],
  });
  job.pid = child.pid ?? null;
  liveChildren.set(id, child);
  child.stdin.end();
  job.status = "running"; job.stage = "starting"; job.message = `${actionLabel(action)} đang khởi động.`; job.startedAt = now(); await saveJob(file, job);

  let stdout = ""; let stderr = ""; let stderrBuffer = "";
  let writeQueue: Promise<void> = Promise.resolve();
  const queueSave = () => { writeQueue = writeQueue.then(async () => { if (cancelledJobs.has(id)) return; await saveJob(file, job); }); return writeQueue; };
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => { stdout += String(chunk); if (stdout.length > 30 * 1024 * 1024) stdout = stdout.slice(-30 * 1024 * 1024); });
  child.stderr.on("data", (chunk) => {
    const text = String(chunk); stderr += text; stderrBuffer += text;
    const lines = stderrBuffer.split(/\r?\n/); stderrBuffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith(PROGRESS_PREFIX)) continue;
      try {
        const progress = JSON.parse(line.slice(PROGRESS_PREFIX.length));
        if (progress.kind === "usage" && progress.usage && typeof progress.usage === "object") {
          const incoming = progress.usage as Partial<AiRequestUsage>;
          const usage: AiRequestUsage = {
            id: String(incoming.id ?? `${job.id}-${Date.now()}-${(job.requests?.length ?? 0) + 1}`),
            at: String(incoming.at ?? new Date().toISOString()),
            stage: String(incoming.stage ?? progress.stage ?? job.stage),
            provider: String(incoming.provider ?? "ollama"),
            model: String(incoming.model ?? progress.model ?? job.model ?? ""),
            inputTokens: incoming.inputTokens == null ? null : Number(incoming.inputTokens),
            outputTokens: incoming.outputTokens == null ? null : Number(incoming.outputTokens),
            contextUsedTokens: incoming.contextUsedTokens == null ? null : Number(incoming.contextUsedTokens),
            contextWindowTokens: incoming.contextWindowTokens == null ? null : Number(incoming.contextWindowTokens),
            contextPercent: incoming.contextPercent == null ? null : Number(incoming.contextPercent),
            totalDurationMs: incoming.totalDurationMs == null ? null : Number(incoming.totalDurationMs),
            loadDurationMs: incoming.loadDurationMs == null ? null : Number(incoming.loadDurationMs),
            languageRepaired: Boolean(incoming.languageRepaired),
          };
          job.requests = [...(job.requests ?? []), usage].slice(-80);
          job.latestUsage = usage;
          job.model = usage.model || job.model;
          job.numCtx = usage.contextWindowTokens || job.numCtx;
        } else {
          job.stage = String(progress.stage ?? job.stage);
          job.message = String(progress.message ?? job.message);
          job.model = progress.model ? String(progress.model) : job.model;
          job.numCtx = Number.isFinite(Number(progress.numCtx)) ? Number(progress.numCtx) : job.numCtx;
        }
        void queueSave();
      } catch { /* ignore malformed progress line */ }
    }
  });
  child.on("error", (error) => { job.status = "failed"; job.stage = "failed"; job.error = { code: (error as any).code, message: error.message }; job.message = error.message; job.completedAt = now(); liveChildren.delete(id); void queueSave(); });
  child.on("close", async (code) => {
    liveChildren.delete(id);
    const persisted = await readJob(file);
    if (cancelledJobs.has(id) || persisted?.status === "cancelled") return;
    if (code === 0) {
      let result: unknown = stdout.trim();
      try { result = stdout.trim() ? JSON.parse(stdout.trim()) : null; } catch { /* keep string */ }
      job.status = "completed"; job.stage = "completed"; job.recoverable = false; job.message = action === "chapter-write-segment" ? "Đã tạo xong một file prose. Có thể viết file tiếp theo hoặc chốt chương." : `${actionLabel(action)} hoàn tất.`; job.result = toJsonValue(result); job.completedAt = now();
    } else {
      job.status = "failed"; job.stage = "failed"; job.recoverable = true; job.error = await parseFailure(stderr, stdout); job.message = job.error.message; job.completedAt = now();
    }
    await queueSave();
  });
  child.unref();
  return job;
}

async function waitForChildClose(child: ChildProcessWithoutNullStreams, timeoutMs = 2500) {
  if (child.exitCode != null || child.signalCode != null) return;
  await Promise.race([
    new Promise<void>((resolve) => child.once("close", () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export async function cancelAiChapterJobServer(projectId: string, jobId: string) {
  const ctx = await jobContext(projectId);
  const file = path.join(ctx.jobsRoot, `${safeId(jobId)}.json`);
  const job = await readJob(file);
  if (!job) throw new Error("AI_JOB_NOT_FOUND");
  if (job.status !== "queued" && job.status !== "running") return job;

  cancelledJobs.add(job.id);
  job.status = "cancelled";
  job.stage = "cancelled";
  job.message = "Đã yêu cầu hủy tác vụ.";
  job.completedAt = now();
  job.error = null;
  job.recoverable = true;
  await saveJob(file, job);

  const child = liveChildren.get(job.id);
  if (child && !child.killed) {
    child.kill();
    await waitForChildClose(child);
  } else if (processAlive(job.pid)) {
    try { process.kill(Number(job.pid)); } catch { /* process may have exited */ }
  }
  liveChildren.delete(job.id);

  if (job.action === "chapter-list-generate" && job.rollbackAvailable) {
    await restoreChapterRegistryRollbackSnapshotServer(projectId, job.id, job.chapter, job.toChapter ?? job.chapter);
    job.rollbackAvailable = false;
    job.rolledBackAt = now();
    job.message = "Đã hủy và khôi phục Draft danh sách chương về trước khi AI chạy.";
    await saveJob(file, job);
  }
  return job;
}

export async function recoverAiChapterJobServer(projectId: string, jobId: string) {
  const ctx = await jobContext(projectId);
  const file = path.join(ctx.jobsRoot, `${safeId(jobId)}.json`);
  const job = await readJob(file);
  if (!job) throw new Error("AI_JOB_NOT_FOUND");
  if (!["interrupted", "failed", "cancelled"].includes(job.status)) throw new Error("Chỉ job interrupted/failed/cancelled mới được Recover.");
  if (!job.recoverable) throw new Error("Job này không còn recovery path an toàn.");

  if (job.action === "chapter-list-generate" && job.rollbackAvailable) {
    await restoreChapterRegistryRollbackSnapshotServer(projectId, job.id, job.chapter, job.toChapter ?? job.chapter);
    job.rollbackAvailable = false;
    job.rolledBackAt = now();
  }
  const next = await startAiChapterJobServer(projectId, job.action, job.chapter, job.instruction ?? "", job.toChapter ?? undefined, job.id, Number(job.attempt ?? 1) + 1, job.anchorNodeId ?? undefined, job.candidateId ?? undefined, job.outlineSessionId ?? undefined, job.ideaId ?? undefined);
  job.recoverable = false;
  job.recoveredBy = next.id;
  job.message = `Đã tạo recovery job ${next.id}.`;
  await saveJob(file, job);
  return next;
}

export async function rollbackAiChapterListJobServer(projectId: string, jobId: string) {
  const ctx = await jobContext(projectId);
  const file = path.join(ctx.jobsRoot, `${safeId(jobId)}.json`);
  const job = await readJob(file);
  if (!job) throw new Error("AI_JOB_NOT_FOUND");
  if (job.action !== "chapter-list-generate") throw new Error("Job này không phải tác vụ tạo danh sách chương.");
  if (job.status !== "completed") throw new Error("Chỉ có thể hoàn tác sau khi AI tạo danh sách chương hoàn tất.");
  if (!job.rollbackAvailable) throw new Error("Snapshot hoàn tác của job này không còn khả dụng.");

  await restoreChapterRegistryRollbackSnapshotServer(projectId, job.id, job.chapter, job.toChapter ?? job.chapter);
  job.rollbackAvailable = false;
  job.rolledBackAt = now();
  job.stage = "rolled-back";
  job.message = "Đã hoàn tác danh sách chương về trạng thái trước khi AI chạy.";
  await saveJob(file, job);
  return job;
}
