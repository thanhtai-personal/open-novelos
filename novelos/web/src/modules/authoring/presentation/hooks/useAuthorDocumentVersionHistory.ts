import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { workspaceRecordVersionService } from "@/modules/workspace-sync/services/workspace-record-version.service";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";

export function useAuthorDocumentVersionHistory({
  remoteProjectId,
  sourceRef,
}: {
  remoteProjectId?: string | null;
  sourceRef: string;
}) {
  const [open, setOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const recordQuery = useQuery({
    queryKey: ["author-document-version-record", remoteProjectId, sourceRef],
    queryFn: () => cloudWorkspaceService.findDocumentBySource(remoteProjectId!, sourceRef),
    enabled: Boolean(open && remoteProjectId && sourceRef),
    staleTime: 15_000,
  });
  const record = useMemo(() => recordQuery.data ?? null, [recordQuery.data]);
  const historyQuery = useQuery({
    queryKey: ["author-document-version-history", remoteProjectId, record?.syncId],
    queryFn: () => workspaceRecordVersionService.list(
      remoteProjectId!, "DOCUMENT", record!.syncId,
    ),
    enabled: Boolean(open && remoteProjectId && record),
  });
  const snapshotQuery = useQuery({
    queryKey: ["author-document-version-snapshot", remoteProjectId, record?.syncId, selectedVersionId],
    queryFn: () => workspaceRecordVersionService.read(
      remoteProjectId!, "DOCUMENT", record!.syncId, selectedVersionId!,
    ),
    enabled: Boolean(open && remoteProjectId && record && selectedVersionId),
  });

  useEffect(() => {
    setSelectedVersionId(null);
  }, [sourceRef]);

  useEffect(() => {
    if (!open || selectedVersionId || !historyQuery.data?.versions.length) return;
    const active = historyQuery.data.versions.find((version) => version.isActive);
    setSelectedVersionId(active?.id ?? historyQuery.data.versions[0].id);
  }, [historyQuery.data?.versions, open, selectedVersionId]);

  async function refresh() {
    if (!open) return;
    await Promise.all([recordQuery.refetch(), historyQuery.refetch()]);
  }

  return {
    open,
    setOpen,
    selectedVersionId,
    setSelectedVersionId,
    record,
    recordQuery,
    historyQuery,
    snapshotQuery,
    refresh,
  };
}
