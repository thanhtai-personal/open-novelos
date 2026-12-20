import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  NotionBindingResponse,
  NotionConnectionStatus,
  NotionPageReference,
  NotionSyncDirection,
  NotionSyncPreview,
  NotionSyncResult,
} from "@/modules/notion-sync/domain/notion-sync.types";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";

const base = "/notion-sync";

export function getNotionConnection() {
  return authenticatedApiRequest<NotionConnectionStatus>(`${base}/connection`);
}

export function startNotionConnection() {
  return authenticatedApiRequest<{ authorizationUrl: string }>(
    `${base}/connection/start`,
    { method: "POST", body: "{}" },
  );
}

export function disconnectNotion() {
  return authenticatedApiRequest<{ disconnected: true }>(`${base}/connection`, {
    method: "DELETE",
  });
}

export function listNotionCloudProjects() {
  return authenticatedApiRequest<CloudWorkspaceSummary[]>(`${base}/projects`);
}

export function listNotionPages(query = "") {
  const search = new URLSearchParams();
  if (query.trim()) search.set("query", query.trim());
  return authenticatedApiRequest<NotionPageReference[]>(
    `${base}/pages${search.size ? `?${search.toString()}` : ""}`,
  );
}

export function getNotionBinding(projectId: string) {
  return authenticatedApiRequest<NotionBindingResponse>(
    `${base}/projects/${encodeURIComponent(projectId)}/binding`,
  );
}

export function saveNotionBinding(projectId: string, input: { pageId: string; pageTitle: string }) {
  return authenticatedApiRequest<NotionBindingResponse>(
    `${base}/projects/${encodeURIComponent(projectId)}/binding`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

export function previewNotionSync(projectId: string, direction: NotionSyncDirection) {
  return authenticatedApiRequest<NotionSyncPreview>(
    `${base}/projects/${encodeURIComponent(projectId)}/preview`,
    { method: "POST", body: JSON.stringify({ direction }) },
  );
}

export function runNotionSync(projectId: string, direction: NotionSyncDirection) {
  return authenticatedApiRequest<NotionSyncResult>(
    `${base}/projects/${encodeURIComponent(projectId)}/run`,
    { method: "POST", body: JSON.stringify({ direction }) },
  );
}
