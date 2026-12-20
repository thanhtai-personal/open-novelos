import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type {
  KnowledgeImportProposal,
  KnowledgeKind,
  KnowledgeRollbackResult,
  KnowledgeSaveResult,
  KnowledgeTemplateView,
} from "@/modules/studio/domain/knowledge.types";
import {
  novelOsAppRoot,
  readJsonFile,
  relativeWorkspacePath,
  resolveWorkspaceProject,
  safeWorkspacePath,
  writeJsonAtomic,
  writeTextAtomic,
} from "@/shared/server/project-workspace";

const MAX_KNOWLEDGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_PREFIXES = ["canon/", "characters/", "writing-profile/", "research/"] as const;

function assertLocalMode() {
  if (process.env.NOVEL_OS_LOCAL_MODE !== "1") {
    throw new Error("Editor tri thức NovelOS chỉ hoạt động ở Local Mode.");
  }
}

function normalizeProjectPath(value: string) {
  return String(value || "").replaceAll("\\", "/").replace(/^\/+/, "").replace(/\/+/g, "/");
}

function assertKnowledgePath(value: string) {
  const normalized = normalizeProjectPath(value);
  if (!normalized.toLowerCase().endsWith(".md")) throw new Error("KNOWLEDGE_MARKDOWN_REQUIRED");
  if (!ALLOWED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    throw new Error("KNOWLEDGE_PATH_OUTSIDE_AUTHORITY_ROOTS");
  }
  return normalized;
}

function slugVietnamese(value: string) {
  return String(value || "tai-lieu")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, (match) => (match === "Đ" ? "D" : "d"))
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-")
    .toLowerCase() || "tai-lieu";
}

function titleFromMarkdown(content: string, fallback: string) {
  const heading = content.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim();
  if (heading) return heading;
  return fallback.replace(/\.(?:md|markdown)$/i, "").replaceAll("_", " ").trim() || "Tài liệu";
}

function frontmatterType(content: string) {
  const match = content.match(/^---\s*\n([\s\S]*?)\n---/);
  if (!match) return "";
  return String(match[1].match(/^\s*type\s*:\s*["']?([^"'\n]+)["']?\s*$/mi)?.[1] ?? "").trim().toLowerCase();
}

function detectKind(content: string, fileName: string): { kind: KnowledgeKind; confidence: KnowledgeImportProposal["confidence"] } {
  const explicit = frontmatterType(content).replaceAll("-", "_");
  if (["character", "nhan_vat", "nhân_vật"].includes(explicit)) return { kind: "character", confidence: "high" };
  if (["timeline", "dòng_thời_gian", "dong_thoi_gian"].includes(explicit)) return { kind: "timeline", confidence: "high" };
  if (["worldbuilding", "world", "canon", "lore"].includes(explicit)) return { kind: "worldbuilding", confidence: "high" };
  if (["writing_style", "style", "voice", "but_phap", "bút_pháp"].includes(explicit)) return { kind: "style", confidence: "high" };
  if (["reference", "research", "source"].includes(explicit)) return { kind: "reference", confidence: "high" };

  const haystack = `${fileName}\n${content.slice(0, 16_000)}`.toLocaleLowerCase("vi");
  const scores: Array<[KnowledgeKind, number]> = [
    ["character", (haystack.match(/nhân vật|tính cách|ngoại hình|động cơ|quan hệ|character arc/giu) ?? []).length],
    ["timeline", (haystack.match(/dòng thời gian|timeline|thời điểm|sự kiện|chương liên quan/giu) ?? []).length],
    ["style", (haystack.match(/văn phong|bút pháp|góc nhìn|pov|show,? don't tell|hội thoại/giu) ?? []).length],
    ["worldbuilding", (haystack.match(/thế giới|worldbuilding|địa lý|hệ thống sức mạnh|thế lực|quy tắc canon/giu) ?? []).length],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  const best = scores[0] ?? (["reference", 0] as [KnowledgeKind, number]);
  if (best[1] >= 3) return { kind: best[0], confidence: best[1] >= 6 ? "high" : "medium" };
  return { kind: "reference", confidence: "low" };
}

function proposedPath(kind: KnowledgeKind, title: string) {
  const slug = slugVietnamese(title);
  if (kind === "character") return `characters/imported/${slug}.md`;
  if (kind === "timeline") return `canon/imports/timeline/${slug}.md`;
  if (kind === "worldbuilding") return `canon/imports/worldbuilding/${slug}.md`;
  if (kind === "style") return `writing-profile/imports/${slug}.md`;
  return `research/imports/${slug}.md`;
}

function headingsFrom(content: string) {
  return content
    .split(/\r?\n/)
    .map((line) => line.match(/^#{1,4}\s+(.+?)\s*$/)?.[1]?.trim())
    .filter((value): value is string => Boolean(value))
    .slice(0, 30);
}

export async function previewKnowledgeImportServer(
  projectId: string,
  fileName: string,
  content: string,
): Promise<KnowledgeImportProposal> {
  assertLocalMode();
  await resolveWorkspaceProject(projectId);
  const cleanContent = content.normalize("NFC");
  if (Buffer.byteLength(cleanContent, "utf8") > MAX_KNOWLEDGE_BYTES) throw new Error("KNOWLEDGE_FILE_TOO_LARGE");
  const title = titleFromMarkdown(cleanContent, fileName);
  const detected = detectKind(cleanContent, fileName);
  const warnings: string[] = [];
  if (!/^#\s+\S+/m.test(cleanContent)) warnings.push("File chưa có H1; nên thêm tiêu đề trước khi ghi vào source.");
  if (detected.confidence === "low") warnings.push("NovelOS chưa chắc loại tài liệu. Hãy chọn lại loại và đường dẫn trước khi lưu.");
  if (detected.kind === "reference") warnings.push("Tài liệu tham khảo sẽ nằm ở research/ và không tự trở thành Canon.");
  return {
    fileName,
    title,
    kind: detected.kind,
    confidence: detected.confidence,
    proposedPath: proposedPath(detected.kind, title),
    headings: headingsFrom(cleanContent),
    warnings,
    content: cleanContent,
  };
}

function templateMeta(id: string): Omit<KnowledgeTemplateView, "content"> {
  if (id === "character") return { id, label: "Nhân vật", description: "Hồ sơ nhân vật, giọng nói, động cơ, quan hệ và continuity.", kind: "character", proposedPath: "characters/imported/ten-nhan-vat.md" };
  if (id === "timeline") return { id, label: "Dòng thời gian", description: "Mốc sự kiện, trạng thái trước/sau và người biết chuyện.", kind: "timeline", proposedPath: "canon/imports/timeline/dong-thoi-gian.md" };
  if (id === "worldbuilding") return { id, label: "Worldbuilding", description: "Địa lý, xã hội, hệ thống sức mạnh, vật phẩm và quy tắc Canon.", kind: "worldbuilding", proposedPath: "canon/imports/worldbuilding/thiet-lap-the-gioi.md" };
  return { id: "writing-style", label: "Phong cách viết", description: "POV, nhịp, hội thoại, mô tả, anti-pattern và mẫu văn.", kind: "style", proposedPath: "writing-profile/imports/huong-dan-van-phong.md" };
}

export async function getKnowledgeTemplatesServer(): Promise<KnowledgeTemplateView[]> {
  assertLocalMode();
  const root = path.join(novelOsAppRoot(), "templates", "knowledge");
  const rows: KnowledgeTemplateView[] = [];
  for (const [id, file] of [["character", "character.md"], ["timeline", "timeline.md"], ["worldbuilding", "worldbuilding.md"], ["writing-style", "writing-style.md"]] as const) {
    const meta = templateMeta(id);
    const content = await fsp.readFile(path.join(root, file), "utf8");
    rows.push({ ...meta, content });
  }
  return rows;
}

function revisionId() {
  return `knowledge-${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveKnowledgeSourceServer(
  projectId: string,
  relativePath: string,
  content: string,
  kind: KnowledgeKind,
): Promise<KnowledgeSaveResult> {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const normalized = assertKnowledgePath(relativePath);
  const cleanContent = content.normalize("NFC");
  if (!cleanContent.trim()) throw new Error("KNOWLEDGE_CONTENT_REQUIRED");
  if (Buffer.byteLength(cleanContent, "utf8") > MAX_KNOWLEDGE_BYTES) throw new Error("KNOWLEDGE_FILE_TOO_LARGE");

  const target = safeWorkspacePath(root, normalized);
  const existed = fs.existsSync(target);
  const previous = existed ? await fsp.readFile(target, "utf8") : "";
  const id = revisionId();
  const historyRoot = path.join(root, project.runtimeRoot || ".novelos", "history", "knowledge", id);
  await fsp.mkdir(historyRoot, { recursive: true });
  if (existed) await writeTextAtomic(path.join(historyRoot, "before.md"), previous);
  await writeJsonAtomic(path.join(historyRoot, "revision.json"), {
    schemaVersion: "1.0",
    id,
    path: normalized,
    kind,
    existed,
    createdAt: new Date().toISOString(),
  });

  await writeTextAtomic(target, cleanContent.endsWith("\n") ? cleanContent : `${cleanContent}\n`);
  return {
    ok: true,
    path: relativeWorkspacePath(root, target),
    revisionId: id,
    created: !existed,
    savedAt: new Date().toISOString(),
  };
}

export async function rollbackKnowledgeRevisionServer(
  projectId: string,
  id: string,
): Promise<KnowledgeRollbackResult> {
  assertLocalMode();
  if (!/^knowledge-[A-Za-z0-9._-]+$/.test(id)) throw new Error("INVALID_KNOWLEDGE_REVISION");
  const { project, root } = await resolveWorkspaceProject(projectId);
  const historyRoot = path.join(root, project.runtimeRoot || ".novelos", "history", "knowledge", id);
  const meta = await readJsonFile<{ path?: string; existed?: boolean } | null>(path.join(historyRoot, "revision.json"), null);
  if (!meta?.path) throw new Error("KNOWLEDGE_REVISION_NOT_FOUND");
  const normalized = assertKnowledgePath(meta.path);
  const target = safeWorkspacePath(root, normalized);
  if (meta.existed) {
    const before = await fsp.readFile(path.join(historyRoot, "before.md"), "utf8");
    await writeTextAtomic(target, before);
  } else if (fs.existsSync(target)) {
    await fsp.unlink(target);
  }
  return {
    ok: true,
    path: normalized,
    restored: Boolean(meta.existed),
    deletedCreatedFile: !meta.existed,
    rolledBackAt: new Date().toISOString(),
  };
}


function normalizeSearch(value: string) {
  return String(value ?? "")
    .normalize("NFKD")
    .toLocaleLowerCase("vi")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function searchTokens(value: string) {
  return [...new Set(normalizeSearch(value).split(/[^a-z0-9\p{L}]+/u).filter((token) => token.length > 1))];
}

function sectionSnippet(text: string, tokens: string[], maxChars = 440) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const normalized = normalizeSearch(clean);
  let at = -1;
  for (const token of tokens) {
    const found = normalized.indexOf(token);
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  if (at < 0) return clean.slice(0, maxChars);
  const start = Math.max(0, at - Math.floor(maxChars * 0.35));
  const end = Math.min(clean.length, start + maxChars);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}

export async function searchKnowledgeSectionsServer(
  projectId: string,
  query: string,
  options: { limit?: number; categories?: string[]; pathPrefix?: string } = {},
) {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const index = await readJsonFile<{
    files?: Array<Record<string, unknown>>;
    sections?: Array<{
      id?: string;
      path?: string;
      heading?: string;
      startLine?: number;
      category?: string;
      authority?: number;
      keywords?: string[];
      text?: string;
      hash?: string;
    }>;
  }>(path.join(runtime, "indexes", "story-section-index.json"), {});
  const manifest = await readJsonFile<{ version?: string | null }>(
    path.join(runtime, "state", "knowledge", "manifest.json"),
    {},
  );
  const sections = index.sections ?? [];
  const tokens = searchTokens(query).slice(0, 32);
  const allowed = options.categories?.length ? new Set(options.categories) : null;
  const prefix = normalizeProjectPath(options.pathPrefix ?? "");
  if (!tokens.length) {
    return {
      query: query.trim(),
      knowledgeVersion: manifest.version ?? null,
      fileCount: index.files?.length ?? 0,
      sectionCount: sections.length,
      results: [],
    };
  }

  const df = new Map(tokens.map((token) => [token, 0]));
  for (const section of sections) {
    const keys = new Set((section.keywords ?? []).map(normalizeSearch));
    const pathTokens = new Set(searchTokens(`${section.path ?? ""} ${section.heading ?? ""}`));
    const body = normalizeSearch(section.text ?? "");
    for (const token of tokens) if (keys.has(token) || pathTokens.has(token) || body.includes(token)) df.set(token, (df.get(token) ?? 0) + 1);
  }
  const total = Math.max(1, sections.length);
  const idf = new Map(tokens.map((token) => {
    const freq = df.get(token) ?? 0;
    return [token, Math.log(1 + (total - freq + 0.5) / (freq + 0.5))] as const;
  }));
  const phrase = normalizeSearch(query.trim());
  const rows = [];

  for (const section of sections) {
    const relative = String(section.path ?? "");
    if (prefix && !relative.startsWith(prefix)) continue;
    if (allowed && !allowed.has(String(section.category ?? ""))) continue;
    const keys = new Set((section.keywords ?? []).map(normalizeSearch));
    const headingTokens = new Set(searchTokens(section.heading ?? ""));
    const pathTokens = new Set(searchTokens(relative));
    const body = normalizeSearch(section.text ?? "");
    let score = Number(section.authority ?? 0) / 70;
    let matched = 0;
    for (const token of tokens) {
      const rarity = Number(idf.get(token) ?? 1);
      if (headingTokens.has(token)) { score += 7 + rarity * 2.1; matched += 1; }
      else if (pathTokens.has(token)) { score += 5 + rarity * 1.8; matched += 1; }
      else if (keys.has(token)) { score += 0.6 + rarity * 1.25; matched += 1; }
      else if (body.includes(token)) { score += 0.25 + rarity * 0.8; matched += 1; }
    }
    if (phrase.length >= 4 && body.includes(phrase)) score += 12;
    if (!matched && !(phrase.length >= 4 && body.includes(phrase))) continue;
    score += Math.min(8, matched * 1.2);
    rows.push({
      id: String(section.id ?? `${relative}:${section.startLine ?? 1}`),
      path: relative,
      heading: String(section.heading ?? "(mở đầu)"),
      startLine: Number(section.startLine ?? 1),
      category: String(section.category ?? "supporting"),
      authority: Number(section.authority ?? 0),
      score: Number(score.toFixed(3)),
      snippet: sectionSnippet(section.text ?? "", tokens),
      hash: section.hash ?? null,
    });
  }

  rows.sort((a, b) => b.score - a.score || b.authority - a.authority || a.path.localeCompare(b.path, "vi"));
  const limit = Math.max(1, Math.min(100, Number(options.limit ?? 30) || 30));
  return {
    query: query.trim(),
    knowledgeVersion: manifest.version ?? null,
    fileCount: index.files?.length ?? 0,
    sectionCount: sections.length,
    results: rows.slice(0, limit),
  };
}
