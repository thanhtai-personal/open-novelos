import { authenticatedApiRequest } from '@/modules/auth/infrastructure/auth.gateway';
import type {
  WorkspaceIdeaMutationInput,
  IdeaStatus,
  IdeaType,
  WorkspaceIdeaRecord,
} from '@/modules/studio/domain/studio.types';

const path = '/admin/workspace-ideas';

function filtersQuery(filters: {
  status?: IdeaStatus;
  type?: IdeaType;
  includeArchive?: boolean;
}) {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  if (filters.type) query.set('type', filters.type);
  if (filters.includeArchive) query.set('includeArchive', 'true');
  const value = query.toString();
  return value ? `?${value}` : '';
}

export function listCloudWorkspaceIdeas(filters: {
  status?: IdeaStatus;
  type?: IdeaType;
  includeArchive?: boolean;
} = {}) {
  return authenticatedApiRequest<WorkspaceIdeaRecord[]>(`${path}${filtersQuery(filters)}`);
}

export function createCloudWorkspaceIdea(input: WorkspaceIdeaMutationInput) {
  return authenticatedApiRequest<WorkspaceIdeaRecord>(path, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCloudWorkspaceIdea(input: WorkspaceIdeaMutationInput & { id: string }) {
  return authenticatedApiRequest<WorkspaceIdeaRecord>(`${path}/${encodeURIComponent(input.id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function archiveCloudWorkspaceIdea(id: string) {
  return authenticatedApiRequest<WorkspaceIdeaRecord>(
    `${path}/${encodeURIComponent(id)}/archive`,
    { method: 'POST', body: '{}' },
  );
}

export function createCloudProjectFromWorkspaceIdea(id: string) {
  return authenticatedApiRequest<{ id: string }>(
    `${path}/${encodeURIComponent(id)}/create-project`,
    { method: 'POST', body: '{}' },
  );
}
