import { CopyCheck, RefreshCw, Save } from "lucide-react";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { InstructionView } from "@/shared/presentation/InstructionView";
import type { ChapterListController } from "@/modules/studio/presentation/hooks/useChapterListController";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ChapterListHeader({ controller }: { controller: ChapterListController }) {
  const { t } = useUiLanguage();
  const { view, rows, busy, notice } = controller;
  if (!view) return null;

  const snapshotBlockedReason = view.draftSourceChanged
    ? t("Bản nháp đang dựa trên dấu vân tay nguồn cũ. Hãy nạp hoặc hợp nhất nguồn mới trước khi tạo bản chốt.", "Draft is based on an older source fingerprint. Load or merge the new source before creating a snapshot.")
    : rows.length === 0
      ? t("Chưa có chương để tạo bản chốt.", "There are no chapters to snapshot.")
      : t("Đóng băng Bản nháp hiện tại thành một ảnh chụp để đối chiếu lịch sử.", "Freeze the current Draft as a snapshot for historical comparison.");

  return (
    <header className="border-y border-border/70 py-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-[.18em] text-emerald-300">{t("Cấu trúc sáng tác", "Writing structure")}</div>
          <div className="mt-1 flex items-center gap-2">
            <h2 className="text-xl font-semibold text-slate-100">{t("Danh sách chương", "Chapter list")}</h2>
            <InstructionView
              title={t("Luồng danh sách chương", "Chapter-list flow")}
              tooltip={t("Danh sách chương chỉ quản lý cấu trúc; trạng thái Đang dùng chỉ thuộc về phiên bản nội dung khi đăng.", "The chapter list manages structure only; Active belongs to published content versions.")}
            >
              <div className="grid gap-3">
                <p>{t("Chỉ cần một chương có trong Bản nháp danh sách chương là có thể mở và chỉnh nội dung ngay.", "Any chapter present in the Draft chapter list can be opened and edited immediately.")}</p>
                <p>{t("Danh sách chương không có trạng thái Đang dùng. Trạng thái này chỉ dành cho phiên bản nội dung đang đăng trên web.", "The chapter list has no active state. Active chapter only applies to the content version currently published on the web.")}</p>
              </div>
            </InstructionView>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {view.draftSourceChanged && (
            <div className="flex items-center border border-slate-700 bg-slate-950/50 p-1">
              <ActionButton
                variant={controller.displayRowsOrigin === "source" ? "primary" : "ghost"}
                size="sm"
                onClick={() => controller.showRowsFrom("source")}
              >
                {t("Nguồn mới", "New source")} · {view.sourceRows.length}
              </ActionButton>
              <ActionButton
                variant={controller.displayRowsOrigin === "draft" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => controller.showRowsFrom("draft")}
              >
                {t("Bản nháp cũ", "Old draft")} · {view.draftRows.length}
              </ActionButton>
            </div>
          )}
          <ActionButton
            variant="secondary"
            size="sm"
            onClick={() => void controller.reloadSource()}
            disabled={Boolean(busy)}
            className="min-w-[9rem]"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            {t("Nạp từ nguồn", "Load from source")}
          </ActionButton>
          <ActionButton
            variant="primary"
            size="sm"
            onClick={() => void controller.saveDraft()}
            disabled={Boolean(busy)}
            className="min-w-[8rem]"
            icon={<Save className="h-3.5 w-3.5" />}
          >
            {t("Lưu", "Save")}
          </ActionButton>
          <ActionButton
            variant="success"
            size="sm"
            onClick={() => void controller.createReady()}
            disabled={Boolean(busy) || view.draftSourceChanged || rows.length === 0}
            className="min-w-[8rem]"
            icon={<CopyCheck className="h-3.5 w-3.5" />}
          >
            {t("Tạo bản chốt", "Create snapshot")}
          </ActionButton>
          <InstructionView title={t("Điều kiện tạo bản chốt", "Snapshot requirements")} tooltip={snapshotBlockedReason} tone={view.draftSourceChanged || rows.length === 0 ? "warning" : "help"}>
            <p>{snapshotBlockedReason}</p>
          </InstructionView>
        </div>
      </div>

      <InlineNotice show={view.draftSourceChanged} tone="warning">
        {t("Danh sách hiện hành đã thay đổi. NovelOS ưu tiên hiển thị bản mới nhất và vẫn giữ bản nháp cũ để đối chiếu. Bấm “Nạp từ nguồn” khi muốn thay bản nháp bằng bản mới.", "The current chapter list changed. NovelOS shows the latest version first and keeps the old draft for comparison. Use “Load from source” to replace the draft with the new version.")}
      </InlineNotice>
      <InlineNotice show={!view.draftSourceChanged && view.draftDirty} tone="neutral">
        {t("Bản nháp có chỉnh sửa khác với danh sách hiện hành. Đây là thay đổi của tác giả; hãy lưu bản nháp. Chỉ cần tạo bản chốt khi muốn lưu ảnh chụp để đối chiếu.", "The draft differs from the current chapter list because of author edits. Save the draft; create a snapshot only when you want a historical checkpoint.")}
      </InlineNotice>
      <InlineNotice show={view.sourceRows.length === 0} tone="warning">
        {t("Danh sách hiện hành chưa có chương nào. Đây chỉ là cảnh báo cấu trúc; tác giả vẫn có thể mở trình soạn thảo và viết tự do, rồi bổ sung danh sách chương khi cần.", "The current chapter list has no chapters yet. This is only a structural warning; authors can still open the editor and write freely, then add a chapter list when useful.")}
      </InlineNotice>
      <InlineNotice show={Boolean(notice)}>{notice}</InlineNotice>
    </header>
  );
}
