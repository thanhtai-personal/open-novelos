export function cloudRecordEditorKind(record) {
  if (record?.recordType === "PROJECT_DATA") return "json";
  if (record?.recordType === "DOCUMENT" && record?.subtype === "CHAPTER") {
    return "manuscript";
  }
  return "markdown";
}

export function cloudChapterNumber(record) {
  const filename =
    String(record?.sourceRef ?? "")
      .split("/")
      .pop() ?? "";
  const filenameMatch = filename.match(
    /^(?:(?:chapter|chuong)[-_ ]*)?0*(\d{1,6})(?=[-_.]|$)/iu,
  );
  const titleMatch = String(record?.title ?? "").match(
    /^(?:chapter|chương|chuong)\s*0*(\d{1,6})\b/iu,
  );
  return Number(filenameMatch?.[1] ?? titleMatch?.[1] ?? 0);
}
