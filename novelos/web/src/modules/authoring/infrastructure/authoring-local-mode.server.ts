export function assertLocalMode() {
  if (process.env.NOVEL_OS_LOCAL_MODE !== "1") {
    throw new Error("Editor NovelOS chỉ hoạt động ở Local Mode.");
  }
}
