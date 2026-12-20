import { createPortal } from "react-dom";
import { Archive, ArrowLeft, X } from "lucide-react";
import { AdminSkillCatalog } from "@/modules/admin-skills/presentation/components/AdminSkillCatalog";
import { AdminSkillDetail } from "@/modules/admin-skills/presentation/components/AdminSkillDetail";
import { AdminSkillDetailSkeleton } from "@/modules/admin-skills/presentation/components/AdminSkillDetailSkeleton";
import type { useAdminSkills } from "@/modules/admin-skills/presentation/hooks/useAdminSkills";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { LoadingView } from "@/shared/presentation/LoadingView";

type SkillState = ReturnType<typeof useAdminSkills>;

export function ArchivedSkillsDrawer({ open, onClose, skills }: { open: boolean; onClose: () => void; skills: SkillState }) {
  const { t } = useUiLanguage();
  const presence = useOverlayPresence(open);
  const [detailOpen, setDetailOpen] = useMobileDetailState();
  const close = () => { setDetailOpen(false); onClose(); };
  if (!presence.mounted || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80]" aria-hidden={!presence.visible} inert={!presence.visible}>
      <button type="button" aria-label={t("Đóng danh sách kỹ năng đã lưu trữ", "Close archived skills")}
        onClick={close} data-visible={presence.visible}
        className="novelos-overlay-backdrop absolute inset-0 bg-black/60" />
      <aside role="dialog" aria-modal="true" aria-labelledby="archived-skills-title"
        onKeyDown={(event) => { if (event.key === "Escape") close(); }}
        data-visible={presence.visible}
        className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex h-dvh w-[min(96vw,52rem)] flex-col border-l border-jade/15">
        <header className="flex items-start justify-between gap-4 border-b border-sidebar-border px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border bg-card/50">
              <Archive className="h-4 w-4 text-muted-foreground" />
            </span>
            <div>
              <h2 id="archived-skills-title" className="font-semibold text-foreground">
                {t("Kỹ năng đã lưu trữ", "Archived skills")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(`${skills.rows.length} phiên bản đã lưu trữ`, `${skills.rows.length} archived versions`)}
              </p>
            </div>
          </div>
          <button type="button" aria-label={t("Đóng", "Close")} onClick={close}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <InlineNotice show={Boolean(skills.error)} tone="error" visibleClassName="mb-4">{skills.error}</InlineNotice>
          {skills.busy === "load" && !skills.rows.length ? (
            <LoadingView className="min-h-[20rem] rounded-lg border border-border/70 bg-card/70" message={t("Đang tải kỹ năng đã lưu trữ…", "Loading archived skills…")} />
          ) : !detailOpen ? (
            <AdminSkillCatalog rows={skills.rows} filterKey={JSON.stringify(skills.filters)}
              selectedId={skills.selectedId ?? undefined} loadingId={skills.detailLoadingId ?? undefined}
              onSelect={(id) => { setDetailOpen(true); void skills.select(id); }} />
          ) : (
            <div>
              <button type="button" onClick={() => setDetailOpen(false)}
                className="mb-4 inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <ArrowLeft className="h-4 w-4" />
                {t("Quay lại kho lưu trữ", "Back to archive")}
              </button>
              {skills.detailLoading ? <AdminSkillDetailSkeleton /> : skills.detail
                ? <AdminSkillDetail detail={skills.detail} busy={skills.busy} note={skills.promotionNote} canAdminister={false} />
                : <div role="status" className="p-8 text-sm text-muted-foreground">{t("Không tải được chi tiết kỹ năng. Thử chọn lại.", "Unable to load detail. Select the skill again.")}</div>}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
