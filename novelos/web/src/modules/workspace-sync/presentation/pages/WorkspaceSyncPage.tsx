import { ArrowLeft, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { ConflictInbox } from "@/modules/workspace-sync/presentation/components/ConflictInbox";
import { ConflictResolver } from "@/modules/workspace-sync/presentation/components/ConflictResolver";
import { SyncPreview } from "@/modules/workspace-sync/presentation/components/SyncPreview";
import { WorkspaceConnectionPanel } from "@/modules/workspace-sync/presentation/components/WorkspaceConnectionPanel";
import { SyncExecutionNotice } from "@/modules/workspace-sync/presentation/components/SyncExecutionNotice";
import { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { workspaceSyncBackHref } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function WorkspaceSyncPage({
  requestedCloudProjectId,
  requestedLocalWorkspaceId,
  requestedLocalProjectId,
  preferredCreationMode,
  embedded = false,
}: {
  requestedCloudProjectId?: string;
  requestedLocalWorkspaceId?: string;
  requestedLocalProjectId?: string;
  preferredCreationMode?: "local" | "cloud";
  embedded?: boolean;
}) {
  const { t } = useUiLanguage();
  const [mobileConflictOpen, setMobileConflictOpen] = useMobileDetailState();
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const sync = useWorkspaceSyncController(
    requestedCloudProjectId,
    requestedLocalWorkspaceId,
    requestedLocalProjectId,
  );
  const selectedConflict =
    sync.preparation?.plan.items.find(
      (item) =>
        item.syncId === sync.selectedConflictId && item.action === "CONFLICT",
    ) ?? null;
  const pendingCommit =
    sync.execution?.pendingCloudCommitCount ??
    sync.preparation?.registry.pendingCloudCommitCount ??
    sync.localRegistry?.pendingCloudCommitCount ??
    0;

  useEffect(() => {
    if (!preferredCreationMode || embedded) return;
    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById(
          preferredCreationMode === "local"
            ? "create-local-workspace"
            : "create-cloud-project",
        )
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [embedded, preferredCreationMode]);

  const Container = embedded ? "div" : "main";
  return (
    <Container
      className={
        embedded
          ? "grid gap-4"
          : "xianxia-shell min-h-screen px-4 py-5 sm:px-6 lg:px-8"
      }
    >
      <div className="mx-auto grid max-w-[1500px] gap-4">
        <EditorialPageHeader
          eyebrow={t(
            "Quyền tác giả độc lập · Storage boundary",
            "Sovereign author control · Storage boundary",
          )}
          title={t("Đồng bộ & Bản quyền", "Sync & ownership")}
          description={t(
            "Local và Cloud là hai đầu lưu trữ độc lập; GitHub và Notion là các đích đồng bộ tùy chọn. Không có đồng bộ ngầm: xem preview và tự quyết định mọi conflict.",
            "Local and Cloud are independent storage endpoints; GitHub and Notion are optional sync targets. Nothing syncs silently: review the preview and decide every conflict.",
          )}
          compact={embedded}
          actions={
            !embedded ? (
              <div className="flex items-center gap-3">
                <AppLink
                  href={workspaceSyncBackHref(requestedCloudProjectId)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> {t("Dự án", "Projects")}
                </AppLink>
                <ThemeToggle compact />
                <LanguageSwitcher />
              </div>
            ) : undefined
          }
        />

        <InlineNotice
          show={Boolean(sync.error)}
          tone="error"
          visibleClassName=""
        >
          {sync.error}
        </InlineNotice>
        <InlineNotice
          show={sync.credentialSyncIssue.length > 0}
          tone="warning"
          visibleClassName=""
        >
          <span>
            {t(
              `Đồng bộ source vẫn hoàn tất, nhưng chưa chuyển được API key ${sync.credentialSyncIssue.join(", ")} lên Cloud. Key Local vẫn được giữ lại.`,
              `Source sync completed, but these API keys could not be moved to Cloud: ${sync.credentialSyncIssue.join(", ")}. The Local keys are still preserved.`,
            )}
          </span>
          <button
            type="button"
            onClick={() => void sync.actions.retryCredentialSync()}
            disabled={Boolean(sync.busy) || sync.credentialSyncBusy}
            className="ml-3 inline-flex items-center gap-1 underline disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" />{" "}
            {sync.credentialSyncBusy
              ? t("Đang thử lại", "Retrying")
              : t("Thử lại", "Retry")}
          </button>
        </InlineNotice>
        <InlineNotice
          show={Boolean(sync.preparation?.linkedLocalRecords)}
          tone="success"
          visibleClassName=""
        >
          {t(
            `Đã nối ${sync.preparation?.linkedLocalRecords ?? 0} file Local với record Cloud hiện có bằng sourceRef và giữ Cloud syncId.`,
            `Linked ${sync.preparation?.linkedLocalRecords ?? 0} Local files to existing Cloud records by sourceRef while preserving Cloud syncId.`,
          )}
        </InlineNotice>
        <InlineNotice
          show={pendingCommit > 0}
          tone="warning"
          visibleClassName=""
        >
          <span>
            {t(
              `Có ${pendingCommit} Cloud mutation chưa commit knowledgeVersion.`,
              `${pendingCommit} Cloud mutations still need a knowledgeVersion commit.`,
            )}
          </span>
          <button
            type="button"
            onClick={() => void sync.actions.retryCommit()}
            disabled={Boolean(sync.busy)}
            className="ml-3 inline-flex items-center gap-1 underline disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" /> {t("Thử lại", "Retry")}
          </button>
        </InlineNotice>

        <WorkspaceConnectionPanel
          sync={sync}
          preferredCreationMode={preferredCreationMode}
        />

        {sync.canPreviewSync && (
          <SyncPreview
            direction={sync.direction}
            plan={sync.preparation?.plan ?? null}
            busy={Boolean(sync.busy)}
            error={sync.error}
            progress={sync.syncProgress}
            pendingCommitCount={pendingCommit}
            onDirection={sync.actions.setDirection}
            onPreview={() => void sync.actions.preview()}
            onForcePreview={() => void sync.actions.previewForce()}
            onCancelForce={sync.actions.cancelForce}
            onSync={() => void sync.actions.execute()}
            onRetryCommit={() => void sync.actions.retryCommit()}
          />
        )}

        {sync.busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("Đang xử lý", "Working")}: {sync.busy}
          </div>
        )}

        <SyncExecutionNotice sync={sync} />

        {sync.preparation && sync.conflicts.length > 0 ? (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-ink/35 bg-amber-ink/10 p-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">
                {t(`${sync.conflicts.length} xung đột cần bạn quyết định`, `${sync.conflicts.length} conflicts need your decision`)}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("Chưa có gì bị ghi đè. Mở panel để so sánh từng xung đột rồi chọn bản giữ lại.", "Nothing has been overwritten. Open the panel to compare each conflict and choose what to keep.")}
              </p>
            </div>
            <SecondaryInfoButton label={t("Xử lý xung đột", "Resolve conflicts")} badge={String(sync.conflicts.length)} onClick={() => setConflictsOpen(true)} />
          </section>
        ) : null}
        <SecondaryInfoDrawer
          open={conflictsOpen && Boolean(sync.preparation)}
          onClose={() => setConflictsOpen(false)}
          title={t("Xung đột đồng bộ", "Sync conflicts")}
          description={t("So sánh bản cục bộ và đám mây, rồi quyết định từng xung đột. Đóng panel không làm mất lựa chọn đã lưu.", "Compare Local and Cloud, then decide each conflict. Closing the panel keeps saved choices.")}
          wide
        >
        {sync.preparation ? (
          <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
            <div className={mobileConflictOpen ? "hidden sm:block" : "block"}>
              <ConflictInbox
                items={sync.conflicts}
                selectedId={sync.selectedConflictId}
                busy={Boolean(sync.busy)}
                onSelect={(item) => {
                  if (sync.busy) return;
                  setMobileConflictOpen(true);
                  void sync.actions.reviewConflict(item);
                }}
              />
            </div>
            <div className={mobileConflictOpen ? "block" : "hidden sm:block"}>
              <button
                type="button"
                onClick={() => setMobileConflictOpen(false)}
                className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground sm:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" />{" "}
                {t("Quay lại danh sách xung đột", "Back to conflicts")}
              </button>
              <ConflictResolver
                item={selectedConflict}
                draft={sync.conflictDraft}
                mergedContent={sync.mergedContent}
                result={sync.resolutionResult}
                busy={Boolean(sync.busy)}
                onMergedContent={sync.actions.setMergedContent}
                onResolve={(resolution) =>
                  void sync.actions.resolveConflict(resolution)
                }
              />
            </div>
          </div>
          ) : null}
        </SecondaryInfoDrawer>
      </div>
    </Container>
  );
}
