import { parseWorkspaceRecord } from "../../workspace-sync/domain/workspace-record-parser.mjs";
import { parseLocalProjectDataRecord } from "../../workspace-sync/domain/project-data-record.mjs";
import { stripNovelOsSyncId } from "../../../../../shared/story-markdown/markdown-utils.mjs";

export function editableCloudRecordContent(record) {
  return stripNovelOsSyncId(record?.contentMd ?? "");
}

/**
 * The rich chapter editor round-trips Markdown through HTML, which joins
 * soft line breaks, collapses blank lines and adds a trailing newline.
 * A draft that differs from the stored text only by that normalization is
 * not an edit: byte comparison flagged every freshly loaded chapter as
 * "unsaved" before the author typed anything.
 */
export function normalizeMarkdownForCompare(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isCloudRecordEditDirty(record, draft) {
  if (!record) return false;
  const stored = editableCloudRecordContent(record);
  return draft !== stored
    && normalizeMarkdownForCompare(draft) !== normalizeMarkdownForCompare(stored);
}

export function shouldPersistCloudRecordEdit(record, draft, options = {}) {
  if (!record) return false;
  if (record.subtype === "CHAPTER" && ["PUBLIC", "APPROVED"].includes(record.versionKind)) return false;
  if (options.startAuthorWorking) {
    return record.subtype === "CHAPTER" && record.versionKind === "RAW";
  }
  const contentJsonChanged = Boolean(options.contentJsonOverride &&
    Object.entries(options.contentJsonOverride).some(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify(record.contentJson?.[key])));
  return Boolean(options.upgradeVersion || contentJsonChanged || isCloudRecordEditDirty(record, draft));
}

export async function buildAuthorChapterWorkingEdit(raw) {
  if (raw?.subtype !== "CHAPTER" || raw.versionKind !== "RAW") {
    throw new Error("AUTHOR_WORKING_REQUIRES_CHAPTER_RAW");
  }
  const sourceRef = raw.sourceRef.replace(/^manuscript\/(?:raw|ready)\//iu, "manuscript/drafts/");
  if (!sourceRef.startsWith("manuscript/drafts/")) {
    throw new Error("AUTHOR_WORKING_SOURCE_PATH_INVALID");
  }
  const { source: _rawSource, ...rawMetadata } = raw.contentJson ?? {};
  return buildCloudRecordEdit(
    { ...raw, sourceRef },
    editableCloudRecordContent(raw),
    rawMetadata,
  );
}

export async function buildCloudRecordEdit(current, contentMd, contentJsonOverride) {
  if (!Number.isInteger(current.revision) || current.revision < 1) {
    throw new Error("CLOUD_RECORD_REVISION_MISSING");
  }
  const parsed = await parseEditedRecord(current, contentMd);
  if (
    !parsed ||
    parsed.recordType !== current.recordType ||
    parsed.subtype !== current.subtype
  ) {
    throw new Error("CLOUD_RECORD_KIND_CHANGED");
  }
  return {
    ...parsed,
    ...(contentJsonOverride
      ? {
          contentJson: {
            ...(current.contentJson && typeof current.contentJson === "object" ? current.contentJson : {}),
            ...(parsed.contentJson && typeof parsed.contentJson === "object" ? parsed.contentJson : {}),
            ...contentJsonOverride,
          },
        }
      : {}),
    cloudId: current.cloudId,
    revision: current.revision,
    versionId: current.versionId,
    versionNumber: current.versionNumber,
  };
}

export async function buildLocalRecordEdit(current, contentMd) {
  const parsed = await parseEditedRecord(current, contentMd);
  if (
    !parsed ||
    parsed.recordType !== current.recordType ||
    parsed.subtype !== current.subtype
  ) {
    throw new Error("LOCAL_RECORD_KIND_CHANGED");
  }
  return {
    ...parsed,
    localPath: current.localPath ?? current.sourceRef,
  };
}

function parseEditedRecord(current, contentMd) {
  if (current.recordType === "PROJECT_DATA") {
    return parseLocalProjectDataRecord(
      current.sourceRef,
      contentMd,
      current.syncId,
    );
  }
  return parseWorkspaceRecord(
    current.sourceRef,
    contentMd,
    current.syncId,
    current.recordType === "SKILL" ? current.contentJson : undefined,
  );
}
