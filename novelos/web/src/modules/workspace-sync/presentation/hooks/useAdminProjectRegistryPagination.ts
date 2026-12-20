import { useEffect, useState } from "react";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";

type SyncController = ReturnType<typeof useWorkspaceSyncController>;

export const PROJECTS_PAGE_SIZE = 10;

export function useAdminProjectRegistryPagination(
  adminProjects: SyncController["adminProjects"],
  ownerlessProjects: SyncController["ownerlessProjects"],
) {
  const [projectsPage, setProjectsPage] = useState(1);
  const [ownerlessPage, setOwnerlessPage] = useState(1);

  useEffect(() => {
    setProjectsPage((current) =>
      Math.min(
        current,
        Math.max(1, Math.ceil(adminProjects.length / PROJECTS_PAGE_SIZE)),
      ),
    );
  }, [adminProjects.length]);

  useEffect(() => {
    setOwnerlessPage((current) =>
      Math.min(
        current,
        Math.max(1, Math.ceil(ownerlessProjects.length / PROJECTS_PAGE_SIZE)),
      ),
    );
  }, [ownerlessProjects.length]);

  return {
    ownerlessPage,
    projectsPage,
    setOwnerlessPage,
    setProjectsPage,
    visibleOwnerlessProjects: ownerlessProjects.slice(
      (ownerlessPage - 1) * PROJECTS_PAGE_SIZE,
      ownerlessPage * PROJECTS_PAGE_SIZE,
    ),
    visibleProjects: adminProjects.slice(
      (projectsPage - 1) * PROJECTS_PAGE_SIZE,
      projectsPage * PROJECTS_PAGE_SIZE,
    ),
  };
}
