import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { AdminCreativeResource, AdminCreativeResourceType } from "@/modules/admin-skills/domain/admin-creative-resource.types";

function segment(type: AdminCreativeResourceType) {
  return type === "MOTIF" ? "motifs" : "styles";
}

export function listAdminCreativeResources(type: AdminCreativeResourceType): Promise<AdminCreativeResource[]> {
  return authenticatedApiRequest<AdminCreativeResource[]>(`/admin/story-resources/${segment(type)}`);
}

export function archiveAdminCreativeResource(type: AdminCreativeResourceType, id: string): Promise<AdminCreativeResource> {
  return authenticatedApiRequest<AdminCreativeResource>(`/admin/story-resources/${segment(type)}/${encodeURIComponent(id)}/archive`, { method: "POST", body: "{}" });
}
