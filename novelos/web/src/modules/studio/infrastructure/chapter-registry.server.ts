import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ChapterRegistryRow, ChapterRegistryVersion, ChapterRegistryView } from "@/modules/studio/domain/chapter-registry.types";
import { readJsonFile, relativeWorkspacePath, resolveWorkspaceProject, writeJsonAtomic } from "@/shared/server/project-workspace";

const REGISTRY_ROOT = "plans/chapter-list";
const DRAFT_FILE = `${REGISTRY_ROOT}/draft.json`;
const READY_DIR = `${REGISTRY_ROOT}/ready`;
const ROLLBACK_DIR = `${REGISTRY_ROOT}/rollback`;

type RegistryPayload = {
  schemaVersion: "1.0" | "1.1";
  id?: string;
  createdAt?: string;
  updatedAt: string;
  sourceFingerprint: string;
  currentSourceFingerprint?: string;
  sourceChangedAt?: string | null;
  rows: ChapterRegistryRow[];
};

function now() { return new Date().toISOString(); }
function fingerprint(rows: ChapterRegistryRow[]) { return createHash("sha256").update(JSON.stringify(rows)).digest("hex"); }
function cleanRow(row: ChapterRegistryRow): ChapterRegistryRow {
  return {
    chapter: Math.max(1, Math.trunc(Number(row.chapter))),
    title: String(row.title ?? "").normalize("NFC").trim(),
    summary: String(row.summary ?? "").normalize("NFC").trim(),
    pov: String(row.pov ?? "").normalize("NFC").trim(),
    ending: String(row.ending ?? "").normalize("NFC").trim(),
    constraints: String(row.constraints ?? "").normalize("NFC").trim(),
    sourcePath: row.sourcePath ? String(row.sourcePath) : null,
    ...(Array.isArray(row.outlineNodeIds) ? {
      outlineNodeIds: [...new Set(row.outlineNodeIds.map((id) => String(id).trim()).filter(Boolean))],
    } : {}),
  };
}
function validateRows(input: ChapterRegistryRow[]) {
  const rows = input.map(cleanRow).filter((row) => row.chapter > 0).sort((a, b) => a.chapter - b.chapter);
  const seen = new Set<number>();
  for (const row of rows) {
    if (seen.has(row.chapter)) throw new Error(`Danh sách chương bị trùng Chương ${row.chapter}.`);
    seen.add(row.chapter);
  }
  return rows;
}

async function context(projectId: string) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const rootDir = path.join(runtime, REGISTRY_ROOT);
  const readyDir = path.join(runtime, READY_DIR);
  const rollbackDir = path.join(runtime, ROLLBACK_DIR);
  await Promise.all([fsp.mkdir(readyDir, { recursive: true }), fsp.mkdir(rollbackDir, { recursive: true })]);
  return { project, root, runtime, rootDir, readyDir, rollbackDir, draftFile: path.join(runtime, DRAFT_FILE) };
}

async function sourceRows(runtime: string): Promise<ChapterRegistryRow[]> {
  const map = await readJsonFile<{ chapterCards?: Array<Record<string, unknown>> }>(path.join(runtime, "state", "development", "story-map.json"), {});
  return (map.chapterCards ?? []).map((card) => cleanRow({
    chapter: Number(card.chapter ?? 0),
    title: String(card.title ?? ""),
    summary: String(card.summary ?? card.plot ?? ""),
    pov: String(card.pov ?? ""),
    ending: String(card.ending ?? ""),
    constraints: String(card.constraints ?? ""),
    sourcePath: card.file ? String(card.file) : null,
    ...(Array.isArray(card.outlineNodeIds) ? { outlineNodeIds: card.outlineNodeIds.map(String) } : {}),
  })).filter((row) => row.chapter > 0 && row.title).sort((a, b) => a.chapter - b.chapter);
}

async function writePayload(file: string, rows: ChapterRegistryRow[], sourceFingerprint: string, extra: Partial<RegistryPayload> = {}) {
  const payload: RegistryPayload = { schemaVersion: "1.1", updatedAt: now(), sourceFingerprint, currentSourceFingerprint: sourceFingerprint, rows: validateRows(rows), ...extra };
  await writeJsonAtomic(file, payload);
  return payload;
}

async function ensureRegistry(projectId: string) {
  const ctx = await context(projectId);
  const source = await sourceRows(ctx.runtime);
  const sourceFingerprint = fingerprint(source);
  let draft = await readJsonFile<RegistryPayload | null>(ctx.draftFile, null);

  if (!source.length) {
    if (!draft) {
      draft = await writePayload(ctx.draftFile, [], sourceFingerprint);
    } else if (draft.currentSourceFingerprint !== sourceFingerprint) {
      draft = { ...draft, currentSourceFingerprint: sourceFingerprint,
        sourceChangedAt: draft.sourceChangedAt ?? now() };
      await writeJsonAtomic(ctx.draftFile, draft);
    }
  } else if (!draft) {
    draft = await writePayload(ctx.draftFile, source, sourceFingerprint);
  } else {
    const draftRows = validateRows(draft.rows ?? []);
    const draftRowsFingerprint = fingerprint(draftRows);
    const previousSourceFingerprint = String(draft.sourceFingerprint ?? "");
    const sourceChanged = previousSourceFingerprint !== sourceFingerprint;
    const draftUntouched = Boolean(previousSourceFingerprint) && draftRowsFingerprint === previousSourceFingerprint;
    const draftMatchesCurrentSource = draftRowsFingerprint === sourceFingerprint;
    const draftEmpty = draftRows.length === 0;

    if (sourceChanged && (draftUntouched || draftMatchesCurrentSource || draftEmpty)) {
      draft = await writePayload(ctx.draftFile, source, sourceFingerprint, {
        sourceChangedAt: null,
        currentSourceFingerprint: sourceFingerprint,
      });
    } else if (sourceChanged) {
      draft = {
        ...draft,
        schemaVersion: "1.1",
        currentSourceFingerprint: sourceFingerprint,
        sourceChangedAt: draft.sourceChangedAt ?? now(),
      };
      await writeJsonAtomic(ctx.draftFile, draft);
    } else if (draft.currentSourceFingerprint !== sourceFingerprint || draft.schemaVersion !== "1.1") {
      draft = {
        ...draft,
        schemaVersion: "1.1",
        currentSourceFingerprint: sourceFingerprint,
        sourceChangedAt: null,
      };
      await writeJsonAtomic(ctx.draftFile, draft);
    }
  }

  // Danh sách chương Draft là registry làm việc duy nhất cho authoring.
  // Ready (nếu có) chỉ là snapshot đối chiếu, không còn là writing gate và không có trạng thái active.
  const draftRowsFingerprint = fingerprint(validateRows(draft?.rows ?? []));
  const draftDirty = Boolean(draft?.sourceFingerprint) && draftRowsFingerprint !== String(draft?.sourceFingerprint ?? "");
  const draftSourceChanged = String(draft?.sourceFingerprint ?? "") !== sourceFingerprint;

  return {
    ctx,
    source,
    sourceFingerprint,
    draft,
    draftDirty,
    draftSourceChanged,
  };
}


async function listReady(ctx: Awaited<ReturnType<typeof context>>, sourceFingerprint: string) {
  const out: ChapterRegistryVersion[] = [];
  for (const entry of await fsp.readdir(ctx.readyDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const file = path.join(ctx.readyDir, entry.name);
    const payload = await readJsonFile<RegistryPayload | null>(file, null);
    if (!payload) continue;
    const stat = await fsp.stat(file);
    const id = String(payload.id ?? entry.name.replace(/\.json$/, ""));
    out.push({
      id,
      path: relativeWorkspacePath(ctx.root, file),
      createdAt: String(payload.createdAt ?? stat.mtime.toISOString()),
      rowCount: payload.rows?.length ?? 0,
      stale: String(payload.sourceFingerprint ?? "") !== sourceFingerprint,
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}


function rollbackFileName(snapshotId: string) {
  return `${snapshotId.replace(/[^A-Za-z0-9._-]/g, "-")}.json`;
}

async function trimRollbackHistory(dir: string, keep = 80) {
  const entries = await Promise.all((await fsp.readdir(dir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map(async (entry) => ({ entry, stat: await fsp.stat(path.join(dir, entry.name)) })));
  entries.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
  await Promise.all(entries.slice(keep).map(({ entry }) => fsp.rm(path.join(dir, entry.name), { force: true })));
}

export async function createChapterRegistryRollbackSnapshotServer(projectId: string, snapshotId: string) {
  const { ctx, draft } = await ensureRegistry(projectId);
  const file = path.join(ctx.rollbackDir, rollbackFileName(snapshotId));
  await writeJsonAtomic(file, draft);
  await trimRollbackHistory(ctx.rollbackDir);
  return { ok: true, snapshotId, path: relativeWorkspacePath(ctx.root, file), rowCount: draft?.rows?.length ?? 0 };
}

export async function restoreChapterRegistryRollbackSnapshotServer(projectId: string, snapshotId: string, fromChapter?: number, toChapter?: number) {
  const { ctx, draft } = await ensureRegistry(projectId);
  const file = path.join(ctx.rollbackDir, rollbackFileName(snapshotId));
  const snapshot = await readJsonFile<RegistryPayload | null>(file, null);
  if (!snapshot) throw new Error("Không còn snapshot để hoàn tác danh sách chương.");

  const ranged = fromChapter != null;
  const from = ranged ? Math.max(1, Math.trunc(Number(fromChapter))) : 1;
  const to = ranged ? Math.max(from, Math.trunc(Number(toChapter ?? fromChapter))) : from;
  const rows = ranged
    ? [
        ...(draft?.rows ?? []).filter((row) => row.chapter < from || row.chapter > to),
        ...(snapshot.rows ?? []).filter((row) => row.chapter >= from && row.chapter <= to),
      ]
    : (snapshot.rows ?? []);
  const restored = await writePayload(ctx.draftFile, rows, String(draft?.sourceFingerprint ?? snapshot.sourceFingerprint ?? ""));
  await fsp.rm(file, { force: true });
  return { ok: true, rows: restored.rows, updatedAt: restored.updatedAt };
}

export async function getChapterRegistryServer(projectId: string): Promise<ChapterRegistryView> {
  const { ctx, source, sourceFingerprint, draft, draftDirty, draftSourceChanged } = await ensureRegistry(projectId);
  return {
    draftRows: validateRows(draft?.rows ?? []),
    sourceRows: source,
    readyVersions: await listReady(ctx, sourceFingerprint),
    draftUpdatedAt: draft?.updatedAt ?? null,
    sourceChanged: draftSourceChanged,
    sourceFingerprint,
    draftDirty,
    draftSourceChanged,
  };
}

export async function saveChapterRegistryDraftServer(projectId: string, rows: ChapterRegistryRow[]) {
  const { ctx, sourceFingerprint } = await ensureRegistry(projectId);
  const payload = await writePayload(ctx.draftFile, rows, sourceFingerprint);
  return { ok: true, path: relativeWorkspacePath(ctx.root, ctx.draftFile), rows: payload.rows, updatedAt: payload.updatedAt };
}

export async function reloadChapterRegistryFromSourceServer(projectId: string) {
  const { ctx, source, sourceFingerprint } = await ensureRegistry(projectId);
  const payload = await writePayload(ctx.draftFile, source, sourceFingerprint);
  return { ok: true, path: relativeWorkspacePath(ctx.root, ctx.draftFile), rows: payload.rows, rowCount: payload.rows.length, updatedAt: payload.updatedAt };
}

export async function createChapterRegistryReadyServer(projectId: string) {
  const { ctx, draft, sourceFingerprint } = await ensureRegistry(projectId);
  if (!(draft?.rows ?? []).length) {
    throw new Error("Draft danh sách chương đang trống. Hãy chapterize source hoặc thêm chapter card trước khi tạo bản chốt.");
  }
  if (String(draft?.sourceFingerprint ?? "") !== sourceFingerprint) {
    throw new Error("Source CURRENT đã đổi sau khi Draft danh sách chương được nạp. Hãy Nạp từ source hoặc lưu lại Draft sau khi review/merge trước khi tạo bản chốt.");
  }
  const existing = (await fsp.readdir(ctx.readyDir)).filter((name) => /^chapter-list-ready-\d+\.json$/.test(name));
  const next = Math.max(0, ...existing.map((name) => Number(name.match(/(\d+)\.json$/)?.[1] ?? 0))) + 1;
  const id = `ready-${String(next).padStart(3, "0")}`;
  const file = path.join(ctx.readyDir, `chapter-list-${id}.json`);
  const payload = await writePayload(file, draft?.rows ?? [], String(draft?.sourceFingerprint ?? ""), { id, createdAt: now() });
  return { ok: true, id, path: relativeWorkspacePath(ctx.root, file), rowCount: payload.rows.length };
}

export async function draftChapterRegistryRowServer(projectId: string, chapter: number) {
  const { draft } = await ensureRegistry(projectId);
  return (draft?.rows ?? []).find((row) => Number(row.chapter) === chapter) ?? null;
}
