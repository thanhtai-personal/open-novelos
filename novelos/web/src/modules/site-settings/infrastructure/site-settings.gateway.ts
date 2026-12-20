import { authenticatedApiRequest, publicApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { LandingSettings } from "@/modules/site-settings/domain/site-settings.types";

export function getPublicLandingSettings(): Promise<LandingSettings> {
  return publicApiRequest<LandingSettings>("/site-settings/landing");
}

export function getAdminLandingSettings(): Promise<LandingSettings> {
  return authenticatedApiRequest<LandingSettings>("/admin/landing-settings");
}

export function updateAdminLandingSettings(
  musicUrl: string | null,
): Promise<LandingSettings> {
  return authenticatedApiRequest<LandingSettings>("/admin/landing-settings", {
    method: "PATCH",
    body: JSON.stringify({ musicUrl }),
  });
}
