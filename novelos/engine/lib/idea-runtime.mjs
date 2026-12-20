import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { ROOT, ensureDir, nowIso } from "@novelos/root/engine/lib/core.mjs";

export const IDEA_ROOT = path.join(ROOT, "ideas");
export const IDEA_ITEMS_ROOT = path.join(IDEA_ROOT, "items");
export const IDEA_ARCHIVE_ROOT = path.join(IDEA_ROOT, "archive");
export const IDEA_REGISTRY = path.join(IDEA_ROOT, "000_IDEA_REGISTRY.md");
export const IDEA_SEQUENCE = path.join(IDEA_ROOT, ".next-id");

const VALID_STATUSES = new Set([
  "NEW",
  "CANDIDATE",
  "ADOPTED",
  "PARKED",
  "REJECTED",
  "DELETED",
]);
const VALID_TYPES = new Set([
  "ARC",
  "SCENE",
  "FORESHADOW",
  "MYSTERY",
  "CHARACTER",
  "WORLDBUILDING",
  "PAYOFF",
  "CRAFT",
  "OTHER",
]);
const VALID_PRIORITIES = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
const VALID_ROLES = new Set(["PROJECT", "SOURCE_PATTERN"]);
const VALID_CREATIVE_SCOPES = new Set([
  "GENERAL",
  "WORLD_INITIAL",
  "MOTIF",
  "SCENE",
]);
const IDEA_RETRIEVAL_INDEX = path.join(
  ROOT,
  ".novelos",
  "indexes",
  "idea-retrieval-index.json",
);

function clean(value) {
  return String(value ?? "").trim();
}

function slugify(value) {
  return (
    clean(value)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/giu, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 72) || "idea"
  );
}

function escapeTable(value) {
  return clean(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function field(content, label) {
  const re = new RegExp(
    `^\\*\\*${label}:\\*\\*\\s*\\\`?([^\\n\\\`]*)\\\`?\\s*$`,
    "mi",
  );
  return clean(content.match(re)?.[1]);
}

function escapeRegExp(value) {
  return String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function section(content, heading) {
  const re = new RegExp(`^##\\s+${escapeRegExp(heading)}\\s*$`, "mi");
  const match = re.exec(content);
  if (!match) return "";
  const rest = content.slice(match.index + match[0].length);
  const next = rest.search(/^##\s+/m);
  return clean(next >= 0 ? rest.slice(0, next) : rest);
}

function parseIdeaFile(file, content, archived = false) {
  const titleLine = clean(
    content.match(/^#\s+(IDEA-\d{4,})\s+[—–-]\s+(.+)$/im)?.[2],
  );
  const type = (field(content, "Type") || "OTHER").toUpperCase();
  const role = (field(content, "Role") || "PROJECT").toUpperCase();
  const inferredCreativeScope = role === "SOURCE_PATTERN"
    ? "MOTIF"
    : type === "SCENE"
      ? "SCENE"
      : type === "WORLDBUILDING"
        ? "WORLD_INITIAL"
        : ["ARC", "FORESHADOW", "MYSTERY", "CHARACTER", "PAYOFF", "CRAFT"].includes(type)
          ? "MOTIF"
          : "GENERAL";
  return {
    id:
      field(content, "Idea ID") ||
      clean(content.match(/^#\s+(IDEA-\d{4,})/im)?.[1]),
    title: titleLine || field(content, "Title"),
    status: (field(content, "Status") || "NEW").toUpperCase(),
    type,
    role,
    creativeScope: (field(content, "Creative scope") || inferredCreativeScope).toUpperCase(),
    scope: field(content, "Scope") || "OPEN",
    priority: (field(content, "Priority") || "MEDIUM").toUpperCase(),
    origin: field(content, "Origin") || "MANUAL",
    tags: field(content, "Tags"),
    ownerLinks: field(content, "Owner links"),
    patternId: field(content, "Pattern ID"),
    motifFamilies: field(content, "Motif families"),
    storyFunctions: field(content, "Story functions"),
    pressureAxes: field(content, "Pressure axes"),
    retrievalKeys: field(content, "Retrieval keys"),
    sourceWorks: field(content, "Source works"),
    useWhen: field(content, "Use when"),
    avoidWhen: field(content, "Avoid when"),
    createdAt: field(content, "Created"),
    updatedAt: field(content, "Updated"),
    summary: section(content, "Tóm tắt"),
    storyValue: section(content, "Giá trị truyện"),
    constraints: section(content, "Ràng buộc / guard"),
    notes: section(content, "Ghi chú triển khai"),
    file,
    archived,
  };
}

async function allIdeaFiles({ includeArchive = false } = {}) {
  const roots = [
    IDEA_ITEMS_ROOT,
    ...(includeArchive ? [IDEA_ARCHIVE_ROOT] : []),
  ];
  const out = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const name of await fsp.readdir(root)) {
      if (
        !name.toLowerCase().endsWith(".md") ||
        name.toUpperCase() === "README.MD"
      )
        continue;
      out.push(path.join(root, name));
    }
  }
  return out;
}

function capsuleText(value, max = 280) {
  const text = clean(value)
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ");
  return text.length <= max
    ? text
    : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function compactIdea(row) {
  // Thin machine-readable index row. Keep retrieval keys for scoring/indexing,
  // but do not duplicate the long author body.
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    type: row.type,
    role: row.role,
    creativeScope: row.creativeScope,
    scope: row.scope,
    priority: row.priority,
    patternId: row.patternId,
    motifFamilies: row.motifFamilies,
    storyFunctions: row.storyFunctions,
    pressureAxes: row.pressureAxes,
    retrievalKeys: row.retrievalKeys,
    sourceWorks: row.sourceWorks,
    useWhen: capsuleText(row.useWhen, 220),
    summary: capsuleText(row.summary, 280),
    file: row.file,
    archived: Boolean(row.archived),
  };
}

function retrievalCapsule(row) {
  // Returned to AI callers after ranking: enough to choose what to open,
  // intentionally omits retrievalKeys/guards/timestamps/full sections.
  return {
    id: row.id,
    title: row.title,
    role: row.role,
    creativeScope: row.creativeScope,
    status: row.status,
    type: row.type,
    priority: row.priority,
    scope: row.scope,
    patternId: row.patternId,
    motifFamilies: row.motifFamilies,
    storyFunctions: row.storyFunctions,
    pressureAxes: row.pressureAxes,
    sourceWorks: row.sourceWorks,
    useWhen: capsuleText(row.useWhen, 220),
    summary: capsuleText(row.summary, 280),
    file: row.file,
  };
}

export async function listIdeas({
  status = null,
  type = null,
  role = null,
  creativeScope = null,
  includeArchive = false,
  full = true,
} = {}) {
  const rows = [];
  for (const file of await allIdeaFiles({ includeArchive })) {
    const content = await fsp.readFile(file, "utf8");
    const row = parseIdeaFile(
      file,
      content,
      file.startsWith(`${IDEA_ARCHIVE_ROOT}${path.sep}`),
    );
    if (!row.id) continue;
    if (status && row.status !== clean(status).toUpperCase()) continue;
    if (type && row.type !== clean(type).toUpperCase()) continue;
    if (role && row.role !== clean(role).toUpperCase()) continue;
    if (
      creativeScope &&
      row.creativeScope !== clean(creativeScope).toUpperCase()
    ) continue;
    const normalized = {
      ...row,
      file: path.relative(ROOT, file).split(path.sep).join("/"),
    };
    rows.push(full ? normalized : compactIdea(normalized));
  }
  return rows.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

const IDEA_SEARCH_STOPWORDS = new Set([
  "cac",
  "cho",
  "cua",
  "duoc",
  "khong",
  "mot",
  "nhieu",
  "nhung",
  "nguoi",
  "nhu",
  "phai",
  "tai",
  "the",
  "thi",
  "trong",
  "tu",
  "voi",
  "gia",
  "tra",
  "nay",
  "kia",
  "day",
  "do",
  "lam",
  "van",
  "rat",
  "hon",
  "sau",
  "truoc",
  "khi",
  "neu",
  "hay",
  "main",
  "source",
  "story",
]);

function ideaTokens(value) {
  return clean(value)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .split(/[^a-z0-9]+/)
    .filter((x) => x.length > 2 && !IDEA_SEARCH_STOPWORDS.has(x));
}

function ideaDocumentFrequency(rows, queryTokens) {
  const df = new Map(queryTokens.map((token) => [token, 0]));
  for (const row of rows) {
    const hay = new Set(
      ideaTokens(
        [
          row.title,
          row.patternId,
          row.retrievalKeys,
          row.motifFamilies,
          row.storyFunctions,
          row.pressureAxes,
          row.tags,
          row.scope,
          row.sourceWorks,
          row.useWhen,
          row.summary,
          row.avoidWhen,
        ]
          .filter(Boolean)
          .join(" "),
      ),
    );
    for (const token of queryTokens)
      if (hay.has(token)) df.set(token, (df.get(token) ?? 0) + 1);
  }
  return df;
}

function scoreIdea(row, queryTokens, documentFrequency, totalRows) {
  if (!queryTokens.length) return 0;
  const fields = [
    [row.title, 9],
    [row.patternId, 8],
    [row.retrievalKeys, 7],
    [row.motifFamilies, 6],
    [row.storyFunctions, 6],
    [row.pressureAxes, 5],
    [row.tags, 5],
    [row.scope, 4],
    [row.sourceWorks, 4],
    [row.useWhen, 4],
    [row.summary, 2],
    [row.avoidWhen, 1],
  ].map(([value, weight]) => [new Set(ideaTokens(value)), weight]);
  let score = 0;
  let matched = 0;
  for (const token of queryTokens) {
    for (const [hay, weight] of fields) {
      if (hay.has(token)) {
        const df = Number(documentFrequency.get(token) ?? 0);
        const idf = 1 + Math.log((Math.max(1, totalRows) + 1) / (df + 1));
        score += weight * idf;
        matched += 1;
        break;
      }
    }
  }
  const coverage = matched / queryTokens.length;
  score += coverage * 12;
  if (queryTokens.length >= 3 && coverage < 0.34) score *= 0.55;
  return Number(score.toFixed(3));
}

async function writeIdeaRetrievalIndex(rows = null) {
  const compactRows = rows ?? (await listIdeas({ full: false }));
  await ensureDir(path.dirname(IDEA_RETRIEVAL_INDEX));
  const payload = {
    schemaVersion: "1.0",
    generatedAt: nowIso(),
    itemCount: compactRows.length,
    rows: compactRows.map((row) => compactIdea(row)),
  };
  await fsp.writeFile(
    IDEA_RETRIEVAL_INDEX,
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8",
  );
  return payload;
}

export async function searchIdeas({
  query = "",
  limit = 8,
  status = null,
  type = null,
  role = null,
  creativeScope = null,
} = {}) {
  const rows = await listIdeas({
    status,
    type,
    role,
    creativeScope,
    full: false,
  });
  const tokens = [...new Set(ideaTokens(query))].slice(0, 32);
  const documentFrequency = ideaDocumentFrequency(rows, tokens);
  const scored = rows
    .map((row) => ({
      ...row,
      score: scoreIdea(row, tokens, documentFrequency, rows.length),
    }))
    .filter((row) => tokens.length === 0 || row.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || a.id.localeCompare(b.id, "en", { numeric: true }),
    );
  await writeIdeaRetrievalIndex(rows);
  return {
    schemaVersion: "1.0",
    query: clean(query),
    filters: {
      status: status ? clean(status).toUpperCase() : null,
      type: type ? clean(type).toUpperCase() : null,
      role: role ? clean(role).toUpperCase() : null,
      creativeScope: creativeScope
        ? clean(creativeScope).toUpperCase()
        : null,
    },
    count: scored.length,
    results: scored
      .slice(0, Math.max(1, Math.min(50, Number(limit) || 8)))
      .map((row) => ({ ...retrievalCapsule(row), score: row.score })),
    retrievalIndex: path
      .relative(ROOT, IDEA_RETRIEVAL_INDEX)
      .split(path.sep)
      .join("/"),
  };
}

async function nextIdeaId() {
  await ensureDir(IDEA_ROOT);
  const rows = await listIdeas({ includeArchive: true });
  const max = rows.reduce(
    (n, row) => Math.max(n, Number(row.id.match(/\d+/)?.[0] ?? 0)),
    0,
  );
  let next = max + 1;
  if (fs.existsSync(IDEA_SEQUENCE)) {
    const stored = Number.parseInt(
      (await fsp.readFile(IDEA_SEQUENCE, "utf8")).trim(),
      10,
    );
    if (Number.isInteger(stored) && stored > next) next = stored;
  }
  await fsp.writeFile(IDEA_SEQUENCE, `${next + 1}\n`, "utf8");
  return `IDEA-${String(next).padStart(4, "0")}`;
}

function assertEnum(value, allowed, label) {
  const normalized = clean(value).toUpperCase();
  if (!allowed.has(normalized))
    throw new Error(
      `${label} không hợp lệ: ${value}. Cho phép: ${[...allowed].join(", ")}`,
    );
  return normalized;
}

export function validateIdeaLifecycle(row) {
  if (
    clean(row?.status).toUpperCase() === "ADOPTED" &&
    !clean(row?.ownerLinks)
  ) {
    throw new Error(
      "Idea ADOPTED cần Owner links trỏ tới owner/outline CURRENT đã nhận ý.",
    );
  }
  return row;
}

function renderIdea(row) {
  return `# ${row.id} — ${row.title}

**Idea ID:** \`${row.id}\`
**Status:** \`${row.status}\`
**Type:** \`${row.type}\`
**Role:** \`${row.role || "PROJECT"}\`
**Creative scope:** \`${row.creativeScope || "GENERAL"}\`
**Scope:** \`${row.scope || "OPEN"}\`
**Priority:** \`${row.priority || "MEDIUM"}\`
**Origin:** \`${row.origin || "MANUAL"}\`
**Tags:** \`${row.tags || ""}\`
**Owner links:** \`${row.ownerLinks || ""}\`
**Pattern ID:** \`${row.patternId || ""}\`
**Motif families:** \`${row.motifFamilies || ""}\`
**Story functions:** \`${row.storyFunctions || ""}\`
**Pressure axes:** \`${row.pressureAxes || ""}\`
**Retrieval keys:** \`${row.retrievalKeys || ""}\`
**Source works:** \`${row.sourceWorks || ""}\`
**Use when:** \`${row.useWhen || ""}\`
**Avoid when:** \`${row.avoidWhen || ""}\`
**Created:** \`${row.createdAt}\`
**Updated:** \`${row.updatedAt}\`

## Tóm tắt

${row.summary || "Chưa ghi."}

## Giá trị truyện

${row.storyValue || "Chưa ghi."}

## Ràng buộc / guard

${row.constraints || "Không được ghi đè hard canon; khi adopt phải quay về owner CURRENT."}

## Ghi chú triển khai

${row.notes || "Chưa ghi."}
`;
}

async function findIdeaPath(id, { includeArchive = true } = {}) {
  const normalized = clean(id).toUpperCase();
  for (const row of await listIdeas({ includeArchive })) {
    if (row.id.toUpperCase() === normalized) return path.join(ROOT, row.file);
  }
  return null;
}

export async function syncIdeaRegistry() {
  await ensureDir(IDEA_ITEMS_ROOT);
  await ensureDir(IDEA_ARCHIVE_ROOT);
  const rows = await listIdeas({ full: false });
  const projectRows = rows.filter((row) => row.role !== "SOURCE_PATTERN");
  const patternRows = rows.filter((row) => row.role === "SOURCE_PATTERN");
  const familyCounts = new Map();
  for (const row of patternRows) {
    for (const family of clean(row.motifFamilies)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)) {
      familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
    }
  }
  const lines = [
    "# IDEA REGISTRY — Demo Story",
    "",
    "> Registry này là **creative backlog / provenance**, không phải canon. `ADOPTED` chỉ có nghĩa ý đã được đưa vào owner/outline được ghi ở `Owner links`; owner đó luôn thắng registry.",
    "",
    '> AI/RAG: registry này cố tình mỏng. Không nạp toàn bộ `ideas/items/`. Dùng `npm run novel -- idea search --query "<bài toán>"` để lọc compact top-k, rồi `idea show --id ...` cho vài item cần đọc sâu.',
    "",
    "## Project ideas",
    "",
    "| ID | Status | Type | Creative scope | Priority | Scope | Ý tưởng |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const row of projectRows) {
    const rel = path
      .relative(IDEA_ROOT, path.join(ROOT, row.file))
      .split(path.sep)
      .join("/");
    lines.push(
      `| [${row.id}](${rel}) | ${escapeTable(row.status)} | ${escapeTable(row.type)} | ${escapeTable(row.creativeScope)} | ${escapeTable(row.priority)} | ${escapeTable(row.scope)} | ${escapeTable(row.title)} |`,
    );
  }
  lines.push(
    "",
    "## Source-pattern library — truy hồi theo nhu cầu, không nạp hàng loạt",
    "",
    `- Pattern items: **${patternRows.length}**`,
    `- Retrieval index runtime: \`${path.relative(ROOT, IDEA_RETRIEVAL_INDEX).split(path.sep).join("/")}\``,
    `- Families: ${
      [...familyCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"))
        .map(([family, count]) => `\`${family}\` (${count})`)
        .join(", ") || "chưa gắn family"
    }`,
    '- Tìm: `npm run novel -- idea search --role SOURCE_PATTERN --query "thi đấu quyền tiếp cận"`',
    "- Đọc sâu: `npm run novel -- idea show --id IDEA-xxxx`",
    "",
    "Source-pattern là craft reference. Nó không tự thành canon, không tự được ADOPT và không được dùng để ép source chạy theo motif.",
    "",
    "## Quy tắc dùng khi dựng dàn ý",
    "",
    "1. Đọc hard canon/owner trước; idea/pattern chỉ là planning context.",
    "2. Lọc bằng query + metadata; chỉ mở full body của vài item thật sự liên quan.",
    "3. Không quota idea và không ép motif vào arc chỉ vì retrieval trả về.",
    "4. Khi project idea được adopt: sửa owner/outline trước hoặc cùng task, sau đó đổi sang `ADOPTED` và ghi `Owner links`.",
    "5. `ADOPTED` không được dùng để ghi đè owner nếu owner về sau thay đổi.",
  );
  await fsp.writeFile(IDEA_REGISTRY, `${lines.join("\n")}\n`, "utf8");
  const retrieval = await writeIdeaRetrievalIndex(rows);
  return {
    count: rows.length,
    projectIdeaCount: projectRows.length,
    sourcePatternCount: patternRows.length,
    registry: path.relative(ROOT, IDEA_REGISTRY).split(path.sep).join("/"),
    retrievalIndex: path
      .relative(ROOT, IDEA_RETRIEVAL_INDEX)
      .split(path.sep)
      .join("/"),
    retrievalItems: retrieval.itemCount,
  };
}

export async function addIdea(args = {}) {
  const title = clean(args.title);
  if (!title) throw new Error("idea add cần --title.");
  const id = await nextIdeaId();
  const now = nowIso();
  const type = assertEnum(args.type ?? "OTHER", VALID_TYPES, "Type");
  const role = assertEnum(args.role ?? "PROJECT", VALID_ROLES, "Role");
  const inferredCreativeScope = role === "SOURCE_PATTERN"
    ? "MOTIF"
    : type === "SCENE"
      ? "SCENE"
      : type === "WORLDBUILDING"
        ? "WORLD_INITIAL"
        : ["ARC", "FORESHADOW", "MYSTERY", "CHARACTER", "PAYOFF", "CRAFT"].includes(type)
          ? "MOTIF"
          : "GENERAL";
  const row = {
    id,
    title,
    status: assertEnum(args.status ?? "NEW", VALID_STATUSES, "Status"),
    type,
    role,
    creativeScope: assertEnum(
      args.creativeScope ?? inferredCreativeScope,
      VALID_CREATIVE_SCOPES,
      "Creative scope",
    ),
    scope: clean(args.scope) || "OPEN",
    priority: assertEnum(
      args.priority ?? "MEDIUM",
      VALID_PRIORITIES,
      "Priority",
    ),
    origin: clean(args.origin) || "MANUAL",
    tags: clean(args.tags),
    ownerLinks: clean(args.ownerLinks),
    patternId: clean(args.patternId),
    motifFamilies: clean(args.motifFamilies),
    storyFunctions: clean(args.storyFunctions),
    pressureAxes: clean(args.pressureAxes),
    retrievalKeys: clean(args.retrievalKeys),
    sourceWorks: clean(args.sourceWorks),
    useWhen: clean(args.useWhen),
    avoidWhen: clean(args.avoidWhen),
    createdAt: now,
    updatedAt: now,
    summary: clean(args.summary),
    storyValue: clean(args.storyValue),
    constraints: clean(args.constraints),
    notes: clean(args.notes),
  };
  validateIdeaLifecycle(row);
  await ensureDir(IDEA_ITEMS_ROOT);
  const file = path.join(IDEA_ITEMS_ROOT, `${id}_${slugify(title)}.md`);
  await fsp.writeFile(file, renderIdea(row), "utf8");
  await syncIdeaRegistry();
  return { ...row, file: path.relative(ROOT, file).split(path.sep).join("/") };
}

export async function showIdea(args = {}) {
  const id = clean(args.id ?? args._?.[2]);
  if (!id) throw new Error("idea show cần --id IDEA-xxxx.");
  const file = await findIdeaPath(id, { includeArchive: true });
  if (!file) throw new Error(`Không tìm thấy idea: ${id}`);
  const content = await fsp.readFile(file, "utf8");
  return {
    ...parseIdeaFile(
      file,
      content,
      file.startsWith(`${IDEA_ARCHIVE_ROOT}${path.sep}`),
    ),
    file: path.relative(ROOT, file).split(path.sep).join("/"),
  };
}

export async function editIdea(args = {}) {
  const current = await showIdea(args);
  if (current.archived)
    throw new Error(`Idea ${current.id} đang ở archive; không edit trực tiếp.`);
  const file = path.join(ROOT, current.file);
  const row = {
    ...current,
    title: clean(args.title) || current.title,
    status: args.status
      ? assertEnum(args.status, VALID_STATUSES, "Status")
      : current.status,
    type: args.type ? assertEnum(args.type, VALID_TYPES, "Type") : current.type,
    role: args.role ? assertEnum(args.role, VALID_ROLES, "Role") : current.role,
    creativeScope: args.creativeScope
      ? assertEnum(args.creativeScope, VALID_CREATIVE_SCOPES, "Creative scope")
      : current.creativeScope,
    scope: args.scope !== undefined ? clean(args.scope) : current.scope,
    priority: args.priority
      ? assertEnum(args.priority, VALID_PRIORITIES, "Priority")
      : current.priority,
    origin: args.origin !== undefined ? clean(args.origin) : current.origin,
    tags: args.tags !== undefined ? clean(args.tags) : current.tags,
    ownerLinks:
      args.ownerLinks !== undefined
        ? clean(args.ownerLinks)
        : current.ownerLinks,
    patternId:
      args.patternId !== undefined ? clean(args.patternId) : current.patternId,
    motifFamilies:
      args.motifFamilies !== undefined
        ? clean(args.motifFamilies)
        : current.motifFamilies,
    storyFunctions:
      args.storyFunctions !== undefined
        ? clean(args.storyFunctions)
        : current.storyFunctions,
    pressureAxes:
      args.pressureAxes !== undefined
        ? clean(args.pressureAxes)
        : current.pressureAxes,
    retrievalKeys:
      args.retrievalKeys !== undefined
        ? clean(args.retrievalKeys)
        : current.retrievalKeys,
    sourceWorks:
      args.sourceWorks !== undefined
        ? clean(args.sourceWorks)
        : current.sourceWorks,
    useWhen: args.useWhen !== undefined ? clean(args.useWhen) : current.useWhen,
    avoidWhen:
      args.avoidWhen !== undefined ? clean(args.avoidWhen) : current.avoidWhen,
    summary: args.summary !== undefined ? clean(args.summary) : current.summary,
    storyValue:
      args.storyValue !== undefined
        ? clean(args.storyValue)
        : current.storyValue,
    constraints:
      args.constraints !== undefined
        ? clean(args.constraints)
        : current.constraints,
    notes: args.notes !== undefined ? clean(args.notes) : current.notes,
    updatedAt: nowIso(),
  };
  validateIdeaLifecycle(row);
  await fsp.writeFile(file, renderIdea(row), "utf8");
  await syncIdeaRegistry();
  return { ...row, file: current.file };
}

export async function deleteIdea(args = {}) {
  const current = await showIdea(args);
  if (current.archived) {
    if (!args.hard)
      return { id: current.id, archived: true, file: current.file };
    await fsp.unlink(path.join(ROOT, current.file));
    return { id: current.id, deleted: true, hard: true };
  }
  const file = path.join(ROOT, current.file);
  if (args.hard) {
    await fsp.unlink(file);
    await syncIdeaRegistry();
    return { id: current.id, deleted: true, hard: true };
  }
  await ensureDir(IDEA_ARCHIVE_ROOT);
  const archived = {
    ...current,
    status: "DELETED",
    updatedAt: nowIso(),
    notes: `${current.notes ? `${current.notes}\n\n` : ""}Archived by NovelOS idea delete.`,
  };
  const target = path.join(IDEA_ARCHIVE_ROOT, path.basename(file));
  await fsp.writeFile(target, renderIdea(archived), "utf8");
  await fsp.unlink(file);
  await syncIdeaRegistry();
  return {
    id: current.id,
    deleted: true,
    hard: false,
    archivedTo: path.relative(ROOT, target).split(path.sep).join("/"),
  };
}
