export interface ThreeWayMergeResult {
  mergedContent: string;
  hasUnresolvedMarkers: boolean;
}
export function createThreeWayMerge(
  baseContent: string | null | undefined,
  localContent: string,
  cloudContent: string,
): ThreeWayMergeResult;
export function containsMergeConflictMarkers(content: string): boolean;
