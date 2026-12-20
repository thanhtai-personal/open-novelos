import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { writePublicWikiProjection } from "@engine/lib/public-wiki-projection.mjs";
import type { ChapterContentVersion, ChapterContentVersionsView } from "@/modules/authoring/domain/content-versions.types";
import { draftChapterRegistryRowServer } from "@/modules/studio/infrastructure/chapter-registry.server";
import {
  readJsonFile,
  relativeWorkspacePath,
  resolveWorkspaceProject,
  safeWorkspacePath,
  writeJsonAtomic,
  writeTextAtomic,
} from "@/shared/server/project-workspace";

const ACTIVE_MANIFEST = "state/publication/active-chapters.json";

type ActiveManifest = {
  schemaVersion: "1.0";
  updatedAt: string | null;
  chapters: Record<string, { chapter: number; readyPath: string; webPath: string; activatedAt: string }>;
};
type MarkdownFileRow = {
  name: string;
  file: string;
  size: number;
  mtime: Date;
  mtimeMs: number;
};

function now() { return new Date().toISOString(); }
function pad5(value: number) { return String(value).padStart(5, "0"); }
function slugVietnamese(value: string) {
  return String(value || "chuong-moi").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, (m) => m === "Đ" ? "D" : "d")
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-+/g, "-") || "chuong-moi";
}
function chapterFromName(name: string) { return Number(name.match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1] ?? 0); }
function segmentFromName(name: string) { return Number(name.match(/(?:--|-)(\d{2,3})(?:\.md)?$/i)?.[1] ?? 0) || null; }
function readyVersionFromName(name: string) { return Number(name.match(/--ready-(\d{3,})\.md$/i)?.[1] ?? 0) || null; }
function headingTitleFromMarkdown(content: string) {
  return content.normalize("NFC").match(/^#\s+Chương\s+\d+\s*(?:[-–—:]\s*)?(.+?)\s*$/mi)?.[1]?.trim() ?? "";
}
function titleFromMarkdown(content: string, chapter: number) {
  return headingTitleFromMarkdown(content) || `Chương ${chapter}`;
}
function rawBaseTitle(content: string, chapter: number) {
  const title = headingTitleFromMarkdown(content).replace(/\s*[-–—:]\s*\d{1,3}\s*$/u, "").trim();
  return title || `Chương ${chapter}`;
}
function stripLeadingHeading(content: string) {
  return content.replace(/^#\s+Chương\s+\d+[^\n]*\n+/iu, "").trim();
}
function mergeRawBodies(bodies: string[]) {
  const out: string[] = [];
  for (const body of bodies.map((value) => value.trim()).filter(Boolean)) {
    if (!out.length) { out.push(body); continue; }
    const previousParagraphs = out[out.length - 1].split(/\n\s*\n/u);
    const currentParagraphs = body.split(/\n\s*\n/u);
    const previousTail = previousParagraphs.at(-1)?.trim() ?? "";
    const currentHead = currentParagraphs[0]?.trim() ?? "";
    // Raw segment có thể lặp nguyên câu cuối của segment trước làm mốc continuity.
    // Chỉ bỏ khi cả paragraph biên giống hệt nhau; không suy diễn / fuzzy-dedupe prose.
    if (previousTail && previousTail === currentHead) currentParagraphs.shift();
    const rest = currentParagraphs.join("\n\n").trim();
    if (rest) out.push(rest);
  }
  return out.join("\n\n");
}

async function listMarkdown(dir: string): Promise<MarkdownFileRow[]> {
  if (!fs.existsSync(dir)) return [];
  const rows: MarkdownFileRow[] = [];
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md") || entry.name.toLowerCase() === "readme.md") continue;
    const file = path.join(dir, entry.name);
    const stat = await fsp.stat(file);
    rows.push({ name: entry.name, file, size: Number(stat.size), mtime: stat.mtime, mtimeMs: Number(stat.mtimeMs) });
  }
  return rows;
}

async function activeManifest(root: string, runtimeRoot: string) {
  const file = path.join(root, runtimeRoot, ACTIVE_MANIFEST);
  return {
    file,
    value: await readJsonFile<ActiveManifest>(file, { schemaVersion: "1.0", updatedAt: null, chapters: {} }),
  };
}

async function canonicalDraftFile(projectId: string, chapter: number) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const drafts = path.join(root, project.manuscriptRoot || "manuscript", "drafts");
  const candidates = (await listMarkdown(drafts)).filter((row) => chapterFromName(row.name) === chapter).sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.file ?? null;
}

export async function getChapterContentVersionsServer(projectId: string, chapter: number): Promise<ChapterContentVersionsView> {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const manuscript = project.manuscriptRoot || "manuscript";
  const runtimeRoot = project.runtimeRoot || ".novelos";
  const [rawRows, readyRows, draftFile, active] = await Promise.all([
    listMarkdown(path.join(root, manuscript, "raw")),
    listMarkdown(path.join(root, manuscript, "ready")),
    canonicalDraftFile(projectId, chapter),
    activeManifest(root, runtimeRoot),
  ]);
  const activeRow = active.value.chapters[String(chapter)] ?? null;
  const map = (kind: "raw" | "ready", rows: Awaited<ReturnType<typeof listMarkdown>>): ChapterContentVersion[] => rows
    .filter((row) => chapterFromName(row.name) === chapter)
    .map((row) => ({
      path: relativeWorkspacePath(root, row.file), name: row.name, chapter, kind,
      version: kind === "ready" ? readyVersionFromName(row.name) : null,
      segment: kind === "raw" ? segmentFromName(row.name) : null,
      size: row.size, modifiedAt: row.mtime.toISOString(),
      active: kind === "ready" && activeRow?.readyPath === relativeWorkspacePath(root, row.file),
    }))
    .sort((a, b) => kind === "raw"
      ? (a.segment ?? 0) - (b.segment ?? 0) || a.modifiedAt.localeCompare(b.modifiedAt)
      : (b.version ?? 0) - (a.version ?? 0) || b.modifiedAt.localeCompare(a.modifiedAt));
  const draftStat = draftFile ? await fsp.stat(draftFile) : null;
  return {
    chapter,
    draftPath: draftFile ? relativeWorkspacePath(root, draftFile) : null,
    draftModifiedAt: draftStat?.mtime.toISOString() ?? null,
    raw: map("raw", rawRows),
    ready: map("ready", readyRows),
    activeReadyPath: activeRow?.readyPath ?? null,
    activeWebPath: activeRow?.webPath ?? null,
  };
}

export async function resetDraftFromRawServer(projectId: string, chapter: number) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const manuscript = project.manuscriptRoot || "manuscript";
  const rawRows = (await listMarkdown(path.join(root, manuscript, "raw")))
    .filter((row) => chapterFromName(row.name) === chapter)
    .sort((a, b) => (segmentFromName(a.name) ?? 0) - (segmentFromName(b.name) ?? 0) || a.mtimeMs - b.mtimeMs);
  if (!rawRows.length) throw new Error(`Chương ${chapter} chưa có Raw để reset.`);
  const contents = await Promise.all(rawRows.map((row) => fsp.readFile(row.file, "utf8")));
  const first = contents[0].normalize("NFC").trim();
  const currentDraft = await canonicalDraftFile(projectId, chapter);
  const currentDraftTitle = currentDraft ? headingTitleFromMarkdown(await fsp.readFile(currentDraft, "utf8")) : "";
  const draftCard = await draftChapterRegistryRowServer(projectId, chapter);
  const placeholderTitle = new RegExp(`^Chương\\s+0*${chapter}$`, "iu").test(currentDraftTitle) ? "" : currentDraftTitle;
  // Raw là lịch sử prose bất biến. Reset thân bài từ Raw nhưng tiêu đề phải theo Draft
  // danh sách chương hiện tại. Heading placeholder kiểu "Chương 1" không được thắng metadata.
  const title = String(draftCard?.title ?? "").trim() || placeholderTitle || rawBaseTitle(first, chapter);
  const rawBodies = contents.map((content) => stripLeadingHeading(content.normalize("NFC"))).filter(Boolean);
  const mergedBody = mergeRawBodies(rawBodies);
  const merged = [`# Chương ${String(chapter).padStart(3, "0")} - ${title}`, mergedBody].filter(Boolean).join("\n\n").trim() + "\n";
  const draftName = `${pad5(chapter)}_Chuong-${chapter}-${slugVietnamese(title)}.md`;
  const draft = safeWorkspacePath(root, `${manuscript}/drafts/${draftName}`);
  await fsp.mkdir(path.dirname(draft), { recursive: true });
  const removedDraftPaths = (await listMarkdown(path.dirname(draft)))
    .filter((row) => chapterFromName(row.name) === chapter && row.file !== draft)
    .map((row) => relativeWorkspacePath(root, row.file));
  for (const relative of removedDraftPaths) await fsp.rm(safeWorkspacePath(root, relative), { force: true });
  await writeTextAtomic(draft, merged);
  return { ok: true, chapter, draftPath: relativeWorkspacePath(root, draft), removedDraftPaths, rawSegments: rawRows.length };
}

export async function publishDraftToReadyServer(projectId: string, chapter: number) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const manuscript = project.manuscriptRoot || "manuscript";
  const runtimeRoot = project.runtimeRoot || ".novelos";
  const draft = await canonicalDraftFile(projectId, chapter);
  if (!draft) throw new Error(`Chương ${chapter} chưa có Draft.`);
  const content = (await fsp.readFile(draft, "utf8")).normalize("NFC");
  if (!content.trim()) throw new Error("Draft đang trống.");
  const title = titleFromMarkdown(content, chapter);
  const readyDir = path.join(root, manuscript, "ready");
  await fsp.mkdir(readyDir, { recursive: true });
  const existing = (await listMarkdown(readyDir)).filter((row) => chapterFromName(row.name) === chapter);
  const nextVersion = Math.max(0, ...existing.map((row) => readyVersionFromName(row.name) ?? 0)) + 1;
  const readyName = `${pad5(chapter)}_Chuong-${chapter}-${slugVietnamese(title)}--ready-${String(nextVersion).padStart(3, "0")}.md`;
  const readyFile = path.join(readyDir, readyName);
  await writeTextAtomic(readyFile, content.endsWith("\n") ? content : `${content}\n`);

  const currentStateFile = path.join(root, runtimeRoot, "state", "narrative", "current-state.json");
  const current = await readJsonFile<Record<string, unknown>>(currentStateFile, { schemaVersion: "2.0", lastCompletedChapter: 0 });
  // lastCompletedChapter chỉ tiến theo chuỗi Ready liên tục; publish thử một chương tương lai không được nhảy state qua các chương còn thiếu.
  const readyChapters = new Set((await listMarkdown(readyDir)).map((row) => chapterFromName(row.name)).filter((value) => value > 0));
  let contiguous = Number(current.lastCompletedChapter ?? 0);
  while (readyChapters.has(contiguous + 1)) contiguous += 1;
  current.lastCompletedChapter = contiguous;
  current.updatedAt = now();
  await writeJsonAtomic(currentStateFile, current);
  return { ok: true, chapter, version: nextVersion, readyPath: relativeWorkspacePath(root, readyFile) };
}

export async function activateReadyChapterServer(projectId: string, chapter: number, readyPath: string) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const manuscript = project.manuscriptRoot || "manuscript";
  const runtimeRoot = project.runtimeRoot || ".novelos";
  const normalized = readyPath.replaceAll("\\", "/");
  if (!normalized.startsWith(`${manuscript}/ready/`) || !normalized.endsWith(".md")) throw new Error("Chỉ có bản Ready for read mới được đặt active.");
  const readyFile = safeWorkspacePath(root, normalized);
  if (!fs.existsSync(readyFile) || chapterFromName(path.basename(readyFile)) !== chapter) throw new Error("READY_VERSION_INVALID");
  const content = (await fsp.readFile(readyFile, "utf8")).normalize("NFC");
  const title = titleFromMarkdown(content, chapter);
  const publicDir = path.join(root, project.websiteRoot || "web", "data", "chapters");
  await fsp.mkdir(publicDir, { recursive: true });
  const webName = `${pad5(chapter)}_Chuong-${chapter}-${slugVietnamese(title)}.md`;
  const webFile = path.join(publicDir, webName);

  // web/data/chapters chỉ là projection của Ready active: dọn mọi bản cùng số chương trước khi copy.
  for (const entry of await fsp.readdir(publicDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    if (chapterFromName(entry.name) === chapter && entry.name !== webName) await fsp.rm(path.join(publicDir, entry.name), { force: true });
  }

  const active = await activeManifest(root, runtimeRoot);
  const previous = active.value.chapters[String(chapter)];
  if (previous?.webPath && previous.webPath !== relativeWorkspacePath(root, webFile)) {
    const old = safeWorkspacePath(root, previous.webPath);
    if (fs.existsSync(old)) await fsp.rm(old, { force: true });
  }
  await writeTextAtomic(webFile, content.endsWith("\n") ? content : `${content}\n`);
  active.value.chapters[String(chapter)] = { chapter, readyPath: normalized, webPath: relativeWorkspacePath(root, webFile), activatedAt: now() };
  active.value.updatedAt = now();
  await writeJsonAtomic(active.file, active.value);

  const graph = await readJsonFile<Record<string, unknown>>(
    path.join(root, runtimeRoot, "state", "graph", "story-graph.json"),
    {},
  );
  await writePublicWikiProjection({
    root,
    runtimeRoot,
    websiteRoot: project.websiteRoot || "web",
    graph: graph as { nodes?: unknown[]; edges?: unknown[] },
  });

  return { ok: true, chapter, readyPath: normalized, webPath: relativeWorkspacePath(root, webFile) };
}
