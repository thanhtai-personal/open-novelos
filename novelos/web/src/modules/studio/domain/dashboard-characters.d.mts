import type { JsonObject } from "@/modules/studio/domain/studio.types";

export type DashboardCharacterSection = JsonObject & {
  category?: string;
  heading?: string;
  path?: string;
  startLine?: number;
};

export function sourceCharacterRows(
  sections?: readonly DashboardCharacterSection[],
): JsonObject[];

export function mergeDashboardCharacters(input?: {
  sourceSections?: readonly DashboardCharacterSection[];
  storedCharacters?: readonly JsonObject[];
  derivedStale?: boolean;
}): JsonObject[];
