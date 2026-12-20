import type { WorkspaceRestoreIssue } from "@/modules/workspace-sync/domain/workspace-session-restore.mjs";
import type { RecentLocalWorkspace } from "@/modules/workspace-sync/domain/workspace-sync.types";

type Translate = (vi: string, en: string) => string;

export function syncStatusLabel(
  state: RecentLocalWorkspace["lastSyncState"],
  t: Translate,
): string {
  if (state === "COMMIT_PENDING")
    return t("Lần đồng bộ gần nhất: chờ ghi nhận", "Last sync: commit pending");
  if (state === "CONFLICT")
    return t("Lần đồng bộ gần nhất: còn xung đột", "Last sync: conflicts remain");
  if (state === "PARTIAL")
    return t("Lần đồng bộ gần nhất: một phần", "Last sync: partial");
  return t("Lần đồng bộ gần nhất: hoàn tất", "Last sync: completed");
}

export function localRestoreMessage(
  issue: WorkspaceRestoreIssue,
  t: Translate,
): string {
  if (issue.code === "PERMISSION_REQUIRED") {
    return t(
      `NovelOS vẫn nhớ thư mục “${issue.name}”, nhưng trình duyệt đã thu hồi quyền đọc/ghi. Bấm “Chọn lại thư mục” rồi chọn thư mục này để cấp lại quyền.`,
      `NovelOS still remembers “${issue.name}”, but the browser revoked read/write access. Choose the folder again to grant access.`,
    );
  }
  if (issue.code === "HANDLE_MISSING") {
    return t(
      `Không còn tìm thấy quyền truy cập thư mục “${issue.name}”. Bấm “Chọn lại thư mục” và chọn thư mục của không gian làm việc cục bộ hiện tại.`,
      `Access to “${issue.name}” is no longer saved. Choose the current Local Workspace folder again.`,
    );
  }
  return t(
    `Không thể mở thư mục nguồn “${issue.name}”. Nếu bạn đã di chuyển thư mục, bấm “Chọn lại thư mục” và chọn vị trí mới có novelos.json.`,
    `The source folder “${issue.name}” cannot be opened. If you moved it, choose the new folder that contains novelos.json.`,
  );
}
