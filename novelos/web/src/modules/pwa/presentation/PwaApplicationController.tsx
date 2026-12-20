import { Download, RefreshCw, X } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { usePwaApplicationController } from "@/modules/pwa/presentation/hooks/usePwaApplicationController";

export function PwaApplicationController() {
  const { t } = useUiLanguage();
  const {
    activateUpdate,
    canInstall,
    dismissInstall,
    hasWaitingUpdate,
    installing,
    requestInstall,
  } = usePwaApplicationController();

  if (!canInstall && !hasWaitingUpdate) return null;

  return (
    <aside
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[90] w-[min(24rem,calc(100vw-2rem))] border border-indigo-300/30 bg-slate-950/95 p-4 shadow-2xl shadow-indigo-950/40 backdrop-blur"
    >
      {hasWaitingUpdate ? (
        <div className="flex items-start gap-3">
          <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-indigo-200" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-foreground">
              {t("Bản cập nhật NovelOS đã sẵn sàng", "A NovelOS update is ready")}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t("Cập nhật khi bạn đã lưu xong bản thảo đang mở.", "Update after you have saved any open draft.")}
            </p>
            <button
              type="button"
              onClick={activateUpdate}
              className="mt-3 inline-flex items-center gap-2 border border-indigo-300/45 bg-indigo-300/15 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-300/25 focus:outline-none focus:ring-2 focus:ring-indigo-300/70"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Cập nhật khi sẵn sàng", "Update when ready")}
            </button>
          </div>
        </div>
      ) : null}

      {canInstall ? (
        <div className={hasWaitingUpdate ? "mt-4 border-t border-border pt-4" : "flex items-start gap-3"}>
          <div className="flex items-start gap-3">
            <Download className="mt-0.5 h-5 w-5 shrink-0 text-indigo-200" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-foreground">
                {t("Cài đặt NovelOS", "Install NovelOS")}
              </h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("Mở Studio như một ứng dụng riêng từ thiết bị của bạn.", "Open Studio as a dedicated app from your device.")}
              </p>
              <button
                type="button"
                onClick={() => void requestInstall()}
                disabled={installing}
                className="mt-3 inline-flex items-center gap-2 border border-indigo-300/45 bg-indigo-300/15 px-3 py-1.5 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-300/25 focus:outline-none focus:ring-2 focus:ring-indigo-300/70 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {installing ? t("Đang mở hộp cài đặt…", "Opening install dialog…") : t("Cài đặt ứng dụng", "Install app")}
              </button>
            </div>
            <button
              type="button"
              onClick={dismissInstall}
              aria-label={t("Ẩn lời mời cài đặt", "Hide installation prompt")}
              className="-mr-1 -mt-1 p-1 text-muted-foreground transition hover:text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-300/70"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
