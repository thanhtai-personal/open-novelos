import { useQuery } from "@tanstack/react-query";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { cloudWorkspaceStoryGraphQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { cloudChapterNumber } from "@/modules/cloud-workspace/domain/cloud-record-editor-kind.mjs";
import { LinkedWritingContextPanel } from "@/modules/authoring/presentation/components/LinkedWritingContextPanel";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type CloudContext = Pick<ReturnType<typeof useCloudWorkspaceController>, "project" | "session" | "dataSource" | "activeLocalWorkspace">;
export function CloudLinkedContextInspector({ cloud, record }: { cloud: CloudContext; record: WorkspaceSyncRecord }) {
  const { t } = useUiLanguage();
  const projectId = cloud.project?.id ?? "";
  // This component is mounted only when the author opens Linked Resources.
  const cloudGraph = useQuery(cloudWorkspaceStoryGraphQuery(cloud.session?.userId ?? null, projectId, cloud.dataSource === "cloud"));
  const localWorkspace = cloud.activeLocalWorkspace;
  const localGraph = useQuery({
    queryKey: ["ux-linked-local-graph", projectId, localWorkspace?.manifest.workspaceId ?? "none"],
    queryFn: () => workspaceConnectionService.readLocalStoryGraph(localWorkspace!),
    enabled: cloud.dataSource === "local" && Boolean(localWorkspace && projectId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const local = cloud.dataSource === "local";
  const loading = local ? localGraph.isPending && localGraph.isFetching : cloudGraph.isPending && cloudGraph.isFetching;
  const error = local ? localGraph.error : cloudGraph.error;
  return (
    <div className="grid min-w-0 gap-2" role="region" aria-label={t("Ngữ cảnh liên kết của chương", "Chapter-linked context")}>
      <div className="text-[11px] text-muted-foreground">{local ? "Local" : "Cloud"} · {t("Chỉ đọc, nạp khi mở", "Read-only, loaded on demand")}</div>
      {loading ? <p role="status" className="rounded border border-border p-3 text-xs text-muted-foreground">{t("Đang đọc Story Graph của nguồn đang chọn…", "Loading the selected source Story Graph…")}</p>
        : error ? <p role="alert" className="rounded border border-destructive/30 p-3 text-xs text-destructive">{t("Không đọc được Story Graph. Vẫn có thể tiếp tục viết.", "Story Graph unavailable; you can still write.")}</p>
        : <LinkedWritingContextPanel
            graph={local ? localGraph.data?.graph ?? null : cloudGraph.data ?? null}
            chapterNumber={cloudChapterNumber(record)}
            chapterSourceRef={record.sourceRef}
            chapterSyncId={record.syncId}
          />}
    </div>
  );
}
