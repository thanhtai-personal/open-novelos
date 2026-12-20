export function localSaveCloudMessage(outcome, t = (_vi, en) => en) {
  switch (outcome?.status) {
    case "SYNCED":
      return t("Đã lưu.", "Saved.");
    case "UNLINKED":
      return t("Đã lưu. Cloud chưa liên kết; bạn có thể Sync sau.", "Saved. Cloud is not linked; you can sync later.");
    case "OFFLINE":
      return t("Đã lưu. Chưa lưu lên Cloud vì thiết bị đang ngoại tuyến.", "Saved. Cloud save is pending because this device is offline.");
    case "SIGNED_OUT":
      return t("Đã lưu. Chưa lưu lên Cloud vì phiên đăng nhập đã hết hạn.", "Saved. Cloud save is pending because your session has expired.");
    case "LOCAL_UNAVAILABLE":
      return t("Đã lưu. Không mở được Local Workspace đã liên kết để đồng bộ Cloud; hãy kết nối lại rồi Sync.", "Saved. The linked Local Workspace could not be opened for Cloud sync; reconnect it and sync.");
    case "NOT_SYNCABLE":
      return t("Đã lưu. Chưa lưu lên Cloud vì đường dẫn này chưa thuộc dữ liệu đồng bộ.", "Saved. Cloud save is pending because this path is not part of syncable data.");
    case "CONFLICT":
      return t(`Đã lưu, nhưng lưu lên Cloud thất bại do xung đột tại ${outcome.sourceRef}. Hãy mở Conflict Resolver rồi Sync.`, `Saved, but Cloud save failed because ${outcome.sourceRef} has a conflict. Resolve it, then sync.`);
    case "FAILED":
      return t(`Đã lưu, nhưng lưu lên Cloud thất bại: ${outcome.message}`, `Saved, but Cloud save failed: ${outcome.message}`);
    default:
      return t("Đã lưu. Có thể Sync lên Cloud sau.", "Saved. You can sync to Cloud later.");
  }
}
