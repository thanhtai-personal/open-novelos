import { useState } from "react";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";

type AdminProject = ReturnType<
  typeof useWorkspaceSyncController
>["adminProjects"][number];

export function useAdminOwnershipTransferForm(adminProjects: AdminProject[]) {
  const [transferProjectId, setTransferProjectId] = useState("");
  const [transferOwnerUserId, setTransferOwnerUserId] = useState("");
  const selectedTransferProject = adminProjects.find(
    (project) => project.id === transferProjectId,
  );

  return {
    transferProjectId,
    setTransferProjectId,
    transferOwnerUserId,
    setTransferOwnerUserId,
    selectedTransferProject,
  };
}
