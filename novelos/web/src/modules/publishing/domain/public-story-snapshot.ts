import type { PublicChapterSnapshot } from "@/modules/publishing/domain/public-story-publication.types";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function publicChaptersFromCloudRecords(
  records: WorkspaceSyncRecord[],
): PublicChapterSnapshot[] {
  return records
    .filter(
      (record) =>
        record.subtype === "CHAPTER" &&
        record.status === "APPROVED" &&
        record.versionKind === "APPROVED" &&
        !record.deleted,
    )
    .map<PublicChapterSnapshot | null>((record) => {
      const number = chapterNumber(record);
      const content = stripLeadingHeading(record.contentMd);
      if (!number || !content || !record.cloudId || !record.versionId) return null;
      return {
        documentId: record.cloudId,
        approvedVersionId: record.versionId,
        number,
        title: record.title.trim() || `Chương ${number}`,
        content,
        excerpt: firstParagraph(content).slice(0, 500),
      } satisfies PublicChapterSnapshot;
    })
    .filter((chapter): chapter is PublicChapterSnapshot => chapter !== null)
    .sort((left, right) => left.number - right.number);
}

function chapterNumber(record: WorkspaceSyncRecord) {
  if (Number.isInteger(record.chapterNumber) && Number(record.chapterNumber) > 0) {
    return Number(record.chapterNumber);
  }
  const labeled = `${record.title} ${record.sourceRef} ${record.contentMd.slice(0, 200)}`
    .match(/(?:Chương|Chuong|chapter)[-_\s]*(\d+)/iu)?.[1];
  if (labeled) return Number(labeled);

  const normalizedPath = record.sourceRef.replaceAll("\\", "/");
  const numericFileName = normalizedPath.match(/(?:^|\/)(\d{1,6})\.md$/iu)?.[1];
  if (numericFileName) return Number(numericFileName);

  const numberedFileName = normalizedPath.match(
    /(?:^|\/)(?:chapter|chuong)[-_]?(\d{1,6})(?:\.[^.]+)?$/iu,
  )?.[1];
  return Number(numberedFileName ?? 0);
}

function stripLeadingHeading(content: string) {
  return content.replace(/^#\s+Chương\s+\d+[^\n]*\n+/iu, "").trim();
}

function firstParagraph(content: string) {
  return (
    content
      .split(/\n\s*\n/u)
      .map((part) => part.trim())
      .find(Boolean) ?? ""
  );
}
