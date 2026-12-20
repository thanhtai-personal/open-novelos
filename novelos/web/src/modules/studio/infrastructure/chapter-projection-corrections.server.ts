import { createHash } from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { appendAuthorProjectionCorrection, applyAuthorProjectionCorrections } from "@novelos/root/engine/lib/chapter-projection-corrections.mjs";
import { stripNovelOsSyncId } from "@novelos/root/shared/story-markdown/markdown-utils.mjs";
import { stripNovelOsSyncEnvelope } from "@novelos/root/shared/story-markdown/sync-envelope.mjs";
import { getProjectDashboardServer } from "@/modules/studio/infrastructure/studio-dashboard.server";
import { resolveProject, safeProjectPath } from "@/modules/studio/infrastructure/studio-core.server";
import { assertLocalMode, writeJsonAtomic } from "@/modules/studio/infrastructure/studio-server.utils";

type CorrectionInput = {
  chapter: number;
  characterId: string;
  expectedRevision: number;
  patch: Record<string, string | null>;
  note: string;
};

const correctionWrites = new Map<string, Promise<void>>();

async function serializeCorrectionWrite<T>(root: string, action: () => Promise<T>): Promise<T> {
  const previous = correctionWrites.get(root) ?? Promise.resolve();
  let release: () => void = () => {};
  const current = new Promise<void>((resolve) => { release = resolve; });
  correctionWrites.set(root, current);
  await previous;
  try { return await action(); }
  finally {
    release();
    if (correctionWrites.get(root) === current) correctionWrites.delete(root);
  }
}

async function readJsonStrict<T>(file: string, fallback: T): Promise<T> {
  let raw: string;
  try { raw = await fsp.readFile(file, "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("PROJECTION_CORRECTION_SOURCE_INVALID");
  return parsed as T;
}

export async function saveAuthorProjectionCorrectionServer(projectId: string, input: CorrectionInput) {
  assertLocalMode();
  const { project, root } = await resolveProject(projectId);
  return serializeCorrectionWrite(root, async () => {
  const dashboard = await getProjectDashboardServer(projectId);
  const visiblePoint = (dashboard.inspector.chapterTimeline.chapters as Array<Record<string, unknown>>)
    .find((row) => Number(row.chapter) === input.chapter);
  if (visiblePoint?.projectionStatus !== "current") throw new Error("CHAPTER_WORLD_STATE_NOT_CURRENT");

  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const timelineFile = path.join(runtime, "state", "timeline", "chapter-state-timeline.json");
  const correctionsFile = path.join(runtime, "state", "timeline", "chapter-projection-corrections.json");
  const timeline = await readJsonStrict<{ chapters?: Array<Record<string, any>>; [key: string]: unknown }>(timelineFile, {});
  const point = timeline.chapters?.find((row) => Number(row.chapter) === input.chapter);
  const projection = point?.projections?.find((row: Record<string, unknown>) => row.characterId === input.characterId);
  if (!point || point.projectionStatus !== "current" || !projection?.characterSourcePath) {
    throw new Error("CHARACTER_PROJECTION_NOT_CURRENT");
  }
  const sourceFiles = Array.isArray(point.sourceFiles) ? point.sourceFiles.filter((value: unknown): value is string => typeof value === "string") : [];
  if (!sourceFiles.length) throw new Error("CHAPTER_MANUSCRIPT_SOURCE_MISSING");
  const contents = await Promise.all(sourceFiles.map(async (relative: string) => {
    const raw = await fsp.readFile(safeProjectPath(root, relative), "utf8");
    return stripNovelOsSyncId(stripNovelOsSyncEnvelope(raw));
  }));
  const liveHash = createHash("sha256").update(contents.join("\n\n")).digest("hex");
  if (liveHash !== point.sourceHash) throw new Error("CHAPTER_MANUSCRIPT_CHANGED");
  await fsp.access(safeProjectPath(root, projection.characterSourcePath));

  const correctionsDocument = await readJsonStrict<{ schemaVersion?: string; revisions?: unknown[] }>(correctionsFile, { schemaVersion: "1.0", revisions: [] });
  const nextCorrections = appendAuthorProjectionCorrection(correctionsDocument, {
    chapter: input.chapter,
    characterId: input.characterId,
    characterSourcePath: projection.characterSourcePath,
    sourceHash: liveHash,
    expectedRevision: input.expectedRevision,
    patch: input.patch,
    note: input.note,
  });
  const characters = Object.fromEntries((Array.isArray(point.characters) ? point.characters : [])
    .filter((row: Record<string, unknown>) => typeof row.name === "string")
    .map(({ name, ...state }: Record<string, unknown>) => [name, state]));
  const applied = applyAuthorProjectionCorrections({
    chapter: input.chapter, sourceHash: liveHash, projections: point.projections,
    characters, projectionStatus: point.projectionStatus, document: nextCorrections,
  });
  if (applied.projectionStatus !== "current") throw new Error("CHARACTER_PROJECTION_CORRECTION_UNRESOLVED");
  const now = new Date().toISOString();
  const nextTimeline = {
    ...timeline,
    generatedAt: now,
    chapters: timeline.chapters?.map((row) => {
      if (Number(row.chapter) === input.chapter) return {
        ...row,
        projections: applied.projections,
        characters: Object.entries(applied.characters).map(([name, state]) => ({ name, ...state }))
          .sort((left, right) => left.name.localeCompare(right.name, "vi")),
        unresolvedCorrections: applied.unresolvedCorrections,
        updatedAt: now,
      };
      if (Number(row.chapter) > input.chapter && row.sourceStatus !== "planned") return {
        ...row,
        projectionStatus: row.projectionStatus === "current" ? "stale" : row.projectionStatus,
        projections: (Array.isArray(row.projections) ? row.projections : []).map((item: Record<string, unknown>) => ({ ...item, stale: true })),
      };
      return row;
    }),
  };
  await writeJsonAtomic(correctionsFile, nextCorrections);
  try { await writeJsonAtomic(timelineFile, nextTimeline); }
  catch { throw new Error("CORRECTION_SAVED_TIMELINE_REFRESH_FAILED: correction source was saved; refresh the chapter timeline before retrying."); }
  return { revision: Number(nextCorrections.revisions.at(-1)?.revision ?? 0), chapter: input.chapter, characterId: input.characterId };
  });
}
