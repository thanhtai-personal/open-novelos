import { STUDIO_NAVIGATION } from "@/modules/studio/domain/studio.constants";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export function normalizeCloudStudioTab(value: unknown): StudioTab | undefined {
  return typeof value === "string" &&
    STUDIO_NAVIGATION.some((item) => item.key === value)
    ? (value as StudioTab)
    : undefined;
}
