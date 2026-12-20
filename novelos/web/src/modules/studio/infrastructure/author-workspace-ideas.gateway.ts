import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  IdeaStatus,
  IdeaType,
  WorkspaceIdeaMutationInput,
  WorkspaceIdeaRecord,
} from "@/modules/studio/domain/studio.types";

const path = "/workspace/ideas";

function filtersQuery(filters: {
  status?: IdeaStatus;
  type?: IdeaType;
  includeArchive?: boolean;
}) {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.type) query.set("type", filters.type);
  if (filters.includeArchive) query.set("includeArchive", "true");
  const value = query.toString();
  return value ? `?${value}` : "";
}

export const authorWorkspaceIdeasApi = {
  list(filters: { status?: IdeaStatus; type?: IdeaType; includeArchive?: boolean } = {}) {
    return authenticatedApiRequest<WorkspaceIdeaRecord[]>(`${path}${filtersQuery(filters)}`);
  },
  create(input: WorkspaceIdeaMutationInput) {
    return authenticatedApiRequest<WorkspaceIdeaRecord>(path, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  update(input: WorkspaceIdeaMutationInput & { id: string }) {
    return authenticatedApiRequest<WorkspaceIdeaRecord>(`${path}/${encodeURIComponent(input.id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
  archive(id: string) {
    return authenticatedApiRequest<WorkspaceIdeaRecord>(
      `${path}/${encodeURIComponent(id)}/archive`,
      { method: "POST", body: "{}" },
    );
  },
  createProjectFromIdea(id: string) {
    return authenticatedApiRequest<{ id: string }>(
      `${path}/${encodeURIComponent(id)}/create-project`,
      { method: "POST", body: "{}" },
    );
  },
};
