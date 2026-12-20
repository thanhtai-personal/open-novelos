const READY_SNAPSHOT = /--ready-(\d{3,})\.md$/i;

function chapterNumber(path, content) {
  const file = String(path).match(/(?:chuong|chapter)[-_ ]*0*(\d{1,6})/i);
  const heading = String(content).match(/^#\s+Chương\s+(\d{1,6})\b/mi);
  const value = Number(file?.[1] ?? heading?.[1] ?? 0);
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function chapterTitle(content, chapter) {
  const match = String(content).match(/^#\s+Chương\s+\d{1,6}\s*(?:[—–:-]\s*)?(.+)?$/mi);
  return match?.[1]?.trim() || `Chương ${chapter}`;
}

/**
 * Builds deterministic outline identity from an approved Ready snapshot.
 * It intentionally does not read or summarize the chapter prose.
 */
export function approvedChapterOutlineNodes(pathsAndContents = []) {
  const latestByChapter = new Map();
  for (const item of pathsAndContents) {
    const sourceFile = String(item?.path ?? "").replaceAll("\\", "/");
    if (!sourceFile.startsWith("manuscript/ready/") || /\/README\.md$/i.test(sourceFile)) continue;
    const snapshot = sourceFile.match(READY_SNAPSHOT);
    if (!snapshot) continue;
    const chapter = chapterNumber(sourceFile, item?.content ?? "");
    if (!chapter) continue;
    const sequence = Number(snapshot[1]);
    const previous = latestByChapter.get(chapter);
    if (previous && (previous.sequence > sequence || (previous.sequence === sequence && previous.sourceFile.localeCompare(sourceFile) >= 0))) continue;
    latestByChapter.set(chapter, { chapter, sequence, sourceFile, content: String(item?.content ?? "") });
  }

  return [...latestByChapter.values()]
    .sort((a, b) => a.chapter - b.chapter)
    .map(({ chapter, sourceFile, content }) => ({
      id: `AUTO-READY-CHAPTER-${String(chapter).padStart(5, "0")}`,
      title: chapterTitle(content, chapter),
      sourceFile,
      line: 1,
      type: "chapter-map",
      status: "APPROVED_CHAPTER_DERIVED",
      parentId: null,
      previousId: null,
      nextId: null,
      summary: "",
      story: "",
      chapter,
      derivedFromChapterPath: sourceFile,
      authorEditable: true,
      chapterizationGate: "NOT_REQUIRED_DERIVED_FROM_APPROVED_CHAPTER",
      characterRefs: [],
      worldRefs: [],
      canonRefs: [],
      raw: "",
    }));
}
