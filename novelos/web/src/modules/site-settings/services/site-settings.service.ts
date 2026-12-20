import {
  getAdminLandingSettings,
  getPublicLandingSettings,
  updateAdminLandingSettings,
} from "@/modules/site-settings/api/site-settings.api";

export const siteSettingsService = {
  getAdminLandingSettings,
  getPublicLandingSettings,
  updateAdminLandingSettings,
} as const;
