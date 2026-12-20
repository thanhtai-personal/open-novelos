import { CloudCog, X } from "lucide-react";
import { WorkspaceSyncPage } from "@/modules/workspace-sync/presentation/pages/WorkspaceSyncPage";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Presence = { mounted: boolean; visible: boolean };

export function WorkspaceSyncDrawer({
  presence,
  requestedCloudProjectId,
  requestedLocalWorkspaceId,
  requestedLocalProjectId,
  onClose,
}: {
  presence: Presence;
  requestedCloudProjectId?: string;
  requestedLocalWorkspaceId?: string;
  requestedLocalProjectId?: string;
  onClose: () => void;
}) {
  const { t } = useUiLanguage();
  if (!presence.mounted) return null;

  return (
    <div className="!fixed inset-0 z-[75]" aria-hidden={!presence.visible}>
      <button
        type="button"
        aria-label={t("Đóng đồng bộ cục bộ / đám mây", "Close Local / Cloud sync")}
        onClick={onClose}
        data-visible={presence.visible}
        className="novelos-overlay-backdrop absolute inset-0 bg-black/55"
      />
      <aside
        data-visible={presence.visible}
        className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex h-dvh w-[min(96vw,58rem)] flex-col border-l border-jade/15"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-sidebar-border px-4 py-3 sm:px-5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-jade/20 bg-jade/10 text-jade">
            <CloudCog className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-[.18em] text-jade/60">
              {t("Cục bộ ↔ Đám mây", "Local ↔ Cloud")}
            </div>
            <h2 className="truncate text-sm font-semibold text-foreground">
              {t("Đồng bộ nhanh", "Quick sync")}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t("Đóng đồng bộ cục bộ / đám mây", "Close Local / Cloud sync")}
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-md border border-sidebar-border text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <WorkspaceSyncPage
            requestedCloudProjectId={requestedCloudProjectId}
            requestedLocalWorkspaceId={requestedLocalWorkspaceId}
            requestedLocalProjectId={requestedLocalProjectId}
            embedded
          />
        </div>
      </aside>
    </div>
  );
}
