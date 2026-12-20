import { parseWorkspaceRecord } from "../../workspace-sync/domain/workspace-record-parser.mjs";

const RECORD_PATHS = {
  editor: (slug, suffix) => `manuscript/drafts/${slug}--${suffix}.md`,
  outline: (slug, suffix) => `outlines/${slug}--${suffix}.md`,
  ideas: (slug, suffix) => `ideas/items/${slug}--${suffix}.md`,
  // Library holds ideas and motifs; a plain library create makes an idea.
  library: (slug, suffix) => `ideas/items/${slug}--${suffix}.md`,
  motifs: (slug, suffix) => `motifs/${slug}--${suffix}.md`,
  plans: (slug, suffix) => `canon/06-danh-sach-chuong/${slug}--${suffix}.md`,
  raw: (slug, suffix) => `manuscript/raw/${slug}--${suffix}.md`,
  drafts: (slug, suffix) => `manuscript/drafts/${slug}--${suffix}.md`,
  source: (slug, suffix) => `canon/${slug}--${suffix}.md`,
  style: (slug, suffix) => `writing-profile/${slug}--${suffix}.md`,
  state: (slug, suffix) => `canon/${slug}--${suffix}.md`,
  worldHistory: (slug, suffix) => `worlds/${slug}--${suffix}.md`,
  timeline: (slug, suffix) => `timelines/${slug}--${suffix}.md`,
  foreshadowing: (slug, suffix) => `canon/07-phuc-but/${slug}--${suffix}.md`,
};

export function canCreateCloudRecord(tab) {
  return Object.hasOwn(RECORD_PATHS, tab);
}

export async function buildNewCloudRecord(tab, title, body, existingRecords = [], syncId = globalThis.crypto.randomUUID()) {
  const normalizedTitle = String(title ?? "").normalize("NFC").trim();
  if (!normalizedTitle) throw new Error("CLOUD_RECORD_TITLE_REQUIRED");
  if (normalizedTitle.length > 500) throw new Error("CLOUD_RECORD_TITLE_TOO_LONG");
  if (!canCreateCloudRecord(tab)) throw new Error(`CLOUD_RECORD_CREATE_UNSUPPORTED: ${tab}`);
  if (!isUuid(syncId)) throw new Error("CLOUD_RECORD_SYNC_ID_INVALID");

  const suffix = syncId.replaceAll("-", "").slice(-10).toLowerCase();
  const slug = slugify(normalizedTitle) || `record-${suffix}`;
  const sourceRef = RECORD_PATHS[tab](slug, suffix);
  if (existingRecords.some((record) => String(record.sourceRef).toLocaleLowerCase("en-US") === sourceRef.toLocaleLowerCase("en-US"))) {
    throw new Error(`CLOUD_RECORD_SOURCE_REF_EXISTS: ${sourceRef}`);
  }

  const normalizedBody = String(body ?? "").replace(/\r\n?/gu, "\n").trim();
  if (normalizedBody.length > 1_990_000) throw new Error("CLOUD_RECORD_CONTENT_TOO_LONG");
  const ideaId = `IDEA-${suffix.toUpperCase()}`;
  const contentMd = tab === "ideas" || tab === "library"
    ? `# ${normalizedTitle}\n\n**Idea ID:** \`${ideaId}\`\n**Status:** \`NEW\`\n\n## Tóm tắt\n\n${normalizedBody}\n`
    : tab === "motifs"
    ? `# ${normalizedTitle}\n\n**Motif ID:** \`MOTIF-${suffix.toUpperCase()}\`\n**Category:** \`GENERAL\`\n**Status:** \`DRAFT\`\n\n## Tóm tắt\n\n${normalizedBody}\n`
    : `# ${normalizedTitle}\n\n**Status:** \`DRAFT\`\n\n${normalizedBody || "## Nội dung\n\n"}`;
  const parsed = await parseWorkspaceRecord(sourceRef, contentMd, syncId);
  if (!parsed) throw new Error(`CLOUD_RECORD_TEMPLATE_INVALID: ${tab}`);
  return parsed;
}

function slugify(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[đĐ]/gu, "d")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 96)
    .replace(/-+$/gu, "");
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}
