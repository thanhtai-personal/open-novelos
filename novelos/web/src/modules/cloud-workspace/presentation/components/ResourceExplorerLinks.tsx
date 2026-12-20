import { useQuery } from "@tanstack/react-query";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { cloudWorkspaceStoryGraphQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Context = Pick<ReturnType<typeof useCloudWorkspaceController>,
  "project" | "session" | "dataSource" | "activeLocalWorkspace">;

function nodeReferencesRecord(node: StoryGraphNode, record: WorkspaceSyncRecord) {
  const data = node.data && typeof node.data === "object" && !Array.isArray(node.data)
    ? node.data as Record<string, unknown> : {};
  return node.id === record.syncId || node.id === record.cloudId
    || node.provenance.sourceFile === record.sourceRef
    || [data.ownerDocumentSyncId, data.documentId, data.targetDocumentId,
      data.sourceRef, data.sourcePath, data.resourceId, data.motifId]
      .some((value) => value === record.syncId || value === record.cloudId || value === record.sourceRef);
}

export function ResourceExplorerLinks({ cloud, record }: { cloud: Context; record: WorkspaceSyncRecord }) {
  const { t } = useUiLanguage();
  const projectId = cloud.project?.id ?? "";
  const localWorkspace = cloud.activeLocalWorkspace;
  const cloudGraph = useQuery(cloudWorkspaceStoryGraphQuery(
    cloud.session?.userId ?? null, projectId, cloud.dataSource === "cloud"));
  const localGraph = useQuery({
    queryKey: ["resource-explorer-local-graph", projectId, localWorkspace?.manifest.workspaceId ?? "none"],
    queryFn: () => workspaceConnectionService.readLocalStoryGraph(localWorkspace!),
    enabled: cloud.dataSource === "local" && Boolean(localWorkspace && projectId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const local = cloud.dataSource === "local";
  const loading = local ? localGraph.isPending : cloudGraph.isPending;
  const error = local ? localGraph.error : cloudGraph.error;
  const graph = local ? localGraph.data?.graph : cloudGraph.data;
  if (loading) return <p role="status" className="text-xs text-muted-foreground">{t("Đang tải liên kết…", "Loading links…")}</p>;
  if (error || !graph) return <p role="alert" className="text-xs text-destructive">{t("Không tải được Story Graph.", "Story Graph unavailable.")}</p>;
  const owners = graph.nodes.filter((node) => nodeReferencesRecord(node, record));
  if (!owners.length) return <p className="text-xs text-muted-foreground">
    {t("Tài nguyên này chưa có node được lập chỉ mục trong Story Graph.", "This resource has no indexed node in Story Graph.")}
  </p>;
  const ownerIds = new Set(owners.map((node) => node.id));
  const linkedEdges = graph.edges.filter((edge) => ownerIds.has(edge.from) || ownerIds.has(edge.to));
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  return <div className="grid gap-3 text-xs">
    <p className="text-muted-foreground">{owners.length} {t("node nguồn", "source nodes")} · {linkedEdges.length} {t("liên kết thực", "stored links")}</p>
    {linkedEdges.length ? <ul className="grid gap-2">{linkedEdges.map((edge) => {
      const outward = ownerIds.has(edge.from);
      const other = byId.get(outward ? edge.to : edge.from);
      return <li key={edge.id} className="rounded border border-border bg-background/30 p-2">
        <span className="font-medium text-foreground">{outward ? "→" : "←"} {other?.label ?? (outward ? edge.to : edge.from)}</span>
        <span className="ml-2 text-muted-foreground">{edge.kind}</span>
      </li>;
    })}</ul> : <p className="text-muted-foreground">{t("Các node này chưa có cạnh liên kết.", "These nodes have no stored edges.")}</p>}
  </div>;
}
