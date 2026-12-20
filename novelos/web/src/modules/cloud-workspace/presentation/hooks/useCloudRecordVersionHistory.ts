import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { VersionedSyncRecordType, WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { workspaceRecordVersionService } from "@/modules/workspace-sync/services/workspace-record-version.service";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";

export function useCloudRecordVersionHistory({
  projectId,
  record,
}: {
  projectId: string;
  record: WorkspaceSyncRecord | null;
}) {
  const [open, setOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const presence = useOverlayPresence(open);
  const recordType = versionedRecordType(record?.recordType);
  const historyQuery = useQuery({
    queryKey: ["cloud-record-version-history", projectId, record?.syncId, recordType],
    queryFn: () => workspaceRecordVersionService.list(projectId, recordType!, record!.syncId),
    enabled: Boolean(projectId && record && recordType),
  });
  const snapshotQuery = useQuery({
    queryKey: ["cloud-record-version-snapshot", projectId, record?.syncId, selectedVersionId, recordType],
    queryFn: () => workspaceRecordVersionService.read(
      projectId, recordType!, record!.syncId, selectedVersionId!,
    ),
    enabled: Boolean(projectId && record && recordType && selectedVersionId),
  });

  useEffect(() => {
    setSelectedVersionId(null);
  }, [record?.syncId]);

  return {
    open,
    setOpen,
    presence,
    selectedVersionId,
    setSelectedVersionId,
    recordType,
    historyQuery,
    snapshotQuery,
    refresh: historyQuery.refetch,
  };
}

function versionedRecordType(
  recordType: WorkspaceSyncRecord["recordType"] | undefined,
): VersionedSyncRecordType | null {
  if (recordType === "DOCUMENT" || recordType === "ENTITY" || recordType === "PROJECT_DATA") {
    return recordType;
  }
  return null;
}
