const SERVER_FILESYSTEM_ERROR = /LOCAL_MODE_REQUIRED|chỉ hoạt động ở Local Mode/iu;

export function studioErrorMessage(cause, fallback) {
  const message = cause instanceof Error ? cause.message : "";
  if (SERVER_FILESYSTEM_ERROR.test(message)) {
    return "Folder Local đã kết nối trong trình duyệt, nhưng thao tác này còn gọi filesystem trên máy chủ NovelOS. Hai nơi lưu trữ khác nhau; bản web hiện chưa thể thực hiện thao tác này qua folder đã chọn.";
  }
  return message || fallback;
}
