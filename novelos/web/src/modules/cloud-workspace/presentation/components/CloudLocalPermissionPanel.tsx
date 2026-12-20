import { FolderKey, Loader2 } from "lucide-react";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

export function CloudLocalPermissionPanel({
  title,
  description,
  busy,
  error,
  onRequest,
  localHref,
  localAccessAction = "CHOOSE_FOLDER",
  rememberedWorkspaceName,
  compact = false,
}: {
  title: string;
  description: string;
  busy: boolean;
  error: string;
  onRequest: () => void;
  localHref?: string;
  localAccessAction?: "OPEN_SYNC" | "RESTORE_SAVED" | "CHOOSE_FOLDER";
  rememberedWorkspaceName?: string;
  compact?: boolean;
}) {
  const { t } = useUiLanguage();
  const connected = localAccessAction === "OPEN_SYNC";
  const restoring = localAccessAction === "RESTORE_SAVED";
  return (
    <section className={`xianxia-panel border-indigo-300/15 ${compact ? "p-4" : "grid min-h-[52vh] place-items-center p-6"}`}>
      <div className={compact ? "" : "max-w-xl text-center"}>
        <div className={`${compact ? "flex items-center gap-3" : ""}`}>
          <div className={`${compact ? "grid h-10 w-10 shrink-0 place-items-center" : "mx-auto grid h-14 w-14 place-items-center"} rounded-xl border border-indigo-300/20 bg-indigo-300/10`}>
            <FolderKey className={`${compact ? "h-5 w-5" : "h-7 w-7"} text-indigo-200`} />
          </div>
          <div className={compact ? "min-w-0" : ""}>
            <h2 className={`${compact ? "text-sm" : "mt-4 text-lg"} font-semibold text-foreground`}>{title}</h2>
            <p className={`${compact ? "mt-1" : "mt-2"} text-sm leading-6 text-muted-foreground`}>{description}</p>
          </div>
        </div>
        {connected && (
          <div className={`${compact ? "mt-4" : "mx-auto mt-5"} w-fit rounded-full border border-jade/25 bg-jade/10 px-3 py-1 text-xs font-medium text-jade`}>
            {t("Đã kết nối cục bộ", "Local connected")}{rememberedWorkspaceName ? ` · ${rememberedWorkspaceName}` : ""}
          </div>
        )}
        {localHref ? (
          <AppLink href={localHref} className={`${compact ? "mt-4" : "mt-5"} inline-flex h-10 items-center justify-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-4 text-sm font-medium text-jade transition-colors hover:bg-jade/15`}>
            <FolderKey className="h-4 w-4" /> {t("Mở bản cục bộ", "Open in Local")}
          </AppLink>
        ) : (
          <button type="button" onClick={onRequest} disabled={busy} className={`${compact ? "mt-4" : "mt-5"} inline-flex h-10 items-center justify-center gap-2 rounded-md border border-indigo-300/25 bg-indigo-300/10 px-4 text-sm font-medium text-indigo-100 transition-colors hover:bg-indigo-300/15 disabled:opacity-50`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderKey className="h-4 w-4" />}
            {connected
              ? t("Mở Nguồn và đồng bộ", "Open Source & Sync")
              : restoring
                ? t(`Khôi phục quyền “${rememberedWorkspaceName ?? "Không gian làm việc cục bộ"}”`, `Restore access to “${rememberedWorkspaceName ?? "Local Workspace"}”`)
                : t("Chọn không gian làm việc cục bộ", "Choose Local Workspace")}
          </button>
        )}
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground/75">
          {localHref || connected
            ? t("Thao tác sẽ ghi vào nguồn cục bộ; dữ liệu đám mây chỉ cập nhật khi bạn chủ động đồng bộ.", "The action writes to Local source; Cloud updates only after an explicit Sync.")
            : restoring
              ? t("NovelOS vẫn nhớ thư mục đã chọn. Trình duyệt chỉ có thể yêu cầu bạn xác nhận lại quyền sau thao tác này.", "NovelOS still remembers the selected folder. The browser may only ask you to confirm access after this action.")
              : t("NovelOS chỉ mở hộp chọn thư mục sau thao tác này; dữ liệu chưa được tự đồng bộ.", "NovelOS opens the directory picker only after this action; data is not synchronized automatically.")}
        </p>
        <InlineNotice show={Boolean(error)} tone="error" visibleClassName="mt-3" className="text-left text-xs">
          {error}
        </InlineNotice>
      </div>
    </section>
  );
}
