// @ts-check
import { isCurrentOutlineNode } from "../../studio/domain/outline-node-lifecycle.mjs";

/** @typedef {import("../../studio/domain/studio.view-types").StudioTab} StudioTab */
/** @typedef {import("../../workspace-sync/domain/workspace-sync.types").WorkspaceSyncRecord} WorkspaceSyncRecord */
/** @typedef {"cloud-records" | "cloud-graph" | "cloud-summary" | "cloud-review" | "local-permission" | "workspace-sync"} CloudCapabilityKind */

/** @satisfies {Record<StudioTab, CloudCapabilityKind>} */
const CAPABILITIES = {
  editor: "cloud-records",
  overview: "cloud-summary",
  outline: "cloud-graph",
  ideas: "cloud-records",
  reviews: "cloud-review",
  plans: "cloud-graph",
  raw: "cloud-records",
  drafts: "cloud-records",
  publishing: "cloud-records",
  source: "cloud-records",
  sync: "workspace-sync",
  style: "cloud-records",
  audits: "cloud-records",
  structure: "cloud-summary",
  state: "cloud-records",
  library: "cloud-records",
  worldHistory: "cloud-records",
  timeline: "cloud-records",
  foreshadowing: "cloud-graph",
  codex: "local-permission",
  patches: "local-permission",
  statistics: "cloud-summary",
  aiConfig: "cloud-summary",
  settings: "cloud-summary",
};

/** @param {StudioTab} tab */
export function cloudStudioCapability(tab) {
  return {
    visible: true,
    kind: Object.prototype.hasOwnProperty.call(CAPABILITIES, tab)
      ? CAPABILITIES[tab]
      : "cloud-records",
  };
}

// Full content is required only where a graph projection or publication must
// evaluate multiple versioned records. Ordinary readers use metadata/detail.
/** @param {StudioTab} tab */
export function cloudTabNeedsWorkspaceSnapshot(tab) {
  return false; // Publishing now loads bounded approved metadata, not workspace content.
}

// A Local Workspace still needs its local records scanned for all editor tabs.
// This is intentionally different from the Cloud snapshot requirement.
/** @param {StudioTab} tab */
export function cloudTabNeedsLocalWorkspaceRecords(tab) {
  if (tab === "timeline" || tab === "overview") return true;
  const capability = cloudStudioCapability(tab);
  return (
    capability.kind === "cloud-records" ||
    capability.kind === "cloud-graph" ||
    tab === "statistics" ||
    tab === "structure"
  );
}

/** @param {WorkspaceSyncRecord[]} records @param {string | null | undefined} syncId */
export function hasAuthorChapterWorking(records, syncId) {
  return Boolean(
    syncId &&
    records.some(
      (record) =>
        !record.deleted &&
        record.syncId === syncId &&
        record.subtype === "CHAPTER" &&
        record.versionKind === "WORKING",
    ),
  );
}

/** @typedef {{ active: WorkspaceSyncRecord[], chapterRawRecords: WorkspaceSyncRecord[], chapterApprovedRecords: WorkspaceSyncRecord[] }} RecordSelection */
/** @typedef {(selection: RecordSelection) => WorkspaceSyncRecord[]} RecordSelector */

/** @satisfies {Record<StudioTab, RecordSelector | null>} */
const RECORD_SELECTORS = {
  editor: ({ active }) =>
    active.filter((record) => record.subtype === "CHAPTER"),
  overview: null,
  outline: ({ active }) =>
    active.filter(
      (record) =>
        record.subtype === "ARC_OUTLINE" &&
        isCurrentOutlineNode({
          kind: "outline",
          status: record.status,
          data: record.contentJson,
        }),
    ),
  ideas: ({ active }) =>
    active.filter((record) => record.recordType === "IDEA"),
  reviews: null,
  plans: ({ active }) =>
    active.filter((record) => record.subtype === "CHAPTER_OUTLINE"),
  raw: ({ active, chapterRawRecords }) =>
    [
      ...active,
      ...chapterRawRecords.filter(
        (record) => !record.deleted && !isChapterReviewReadme(record.sourceRef),
      ),
    ].filter(
      (record) => record.subtype === "CHAPTER" && record.status === "RAW",
    ),
  drafts: ({ active }) =>
    active.filter(
      (record) =>
        record.subtype === "CHAPTER" &&
        (record.status === "DRAFT" || record.status === "APPROVED"),
    ),
  publishing: ({ active, chapterApprovedRecords }) => [
    ...active.filter(
      (record) =>
        record.subtype === "CHAPTER" &&
        record.status === "APPROVED" &&
        record.versionKind === "APPROVED" &&
        !chapterApprovedRecords.some(
          (approved) => approved.syncId === record.syncId,
        ),
    ),
    ...chapterApprovedRecords.filter(
      (record) =>
        !record.deleted &&
        !isChapterReviewReadme(record.sourceRef) &&
        record.subtype === "CHAPTER" &&
        record.status === "APPROVED" &&
        record.versionKind === "APPROVED",
    ),
  ],
  source: ({ active }) => active,
  sync: null,
  style: ({ active }) =>
    active.filter((record) => record.subtype === "STYLE_GUIDE"),
  audits: ({ active }) =>
    active.filter(
      (record) =>
        record.subtype === "AUDIT" ||
        record.sourceRef.toLowerCase().includes("audit"),
    ),
  structure: null,
  state: ({ active }) => active.filter((record) => record.subtype === "CANON"),
  library: ({ active }) =>
    active.filter(
      (record) => record.recordType === "IDEA" || record.recordType === "MOTIF",
    ),
  worldHistory: ({ active }) =>
    active.filter(
      (record) =>
        record.subtype === "WORLD" ||
        record.subtype === "LOCATION" ||
        record.sourceRef.toLowerCase().startsWith("worlds/"),
    ),
  timeline: ({ active }) =>
    active.filter((record) => record.subtype === "TIMELINE"),
  foreshadowing: ({ active }) =>
    active.filter((record) => record.subtype === "THREAD"),
  codex: null,
  patches: null,
  statistics: null,
  aiConfig: null,
  settings: null,
};

/** @param {StudioTab} tab @param {WorkspaceSyncRecord[]} records @param {WorkspaceSyncRecord[]} chapterRawRecords @param {WorkspaceSyncRecord[]} chapterApprovedRecords */
export function recordsForCloudStudioTab(
  tab,
  records,
  chapterRawRecords = [],
  chapterApprovedRecords = [],
) {
  const active = records.filter(
    (record) => !record.deleted && !isChapterReviewReadme(record.sourceRef),
  );
  const selector = Object.prototype.hasOwnProperty.call(RECORD_SELECTORS, tab)
    ? RECORD_SELECTORS[tab]
    : null;
  return selector
    ? selector({ active, chapterRawRecords, chapterApprovedRecords })
    : [];
}

/** @param {string} sourceRef */
function isChapterReviewReadme(sourceRef) {
  const normalized = sourceRef.replaceAll("\\", "/");
  return (
    /^manuscript\/(?:raw|drafts|ready)\/(?:.*\/)?readme\.md$/iu.test(
      normalized,
    ) || /^canon\/06-danh-sach-chuong\/(?:.*\/)?readme\.md$/iu.test(normalized)
  );
}
