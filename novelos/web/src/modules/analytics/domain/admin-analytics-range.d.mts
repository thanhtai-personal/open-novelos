import type { AnalyticsRangePreset } from "./analytics-dashboard.types";

export type AnalyticsRangeIssue = "missing" | "invalid" | "reverse";
export function validateAnalyticsCustomRange(from: string, to: string): AnalyticsRangeIssue | null;
export function analyticsRangeKey(preset: AnalyticsRangePreset, from: string, to: string): string;
