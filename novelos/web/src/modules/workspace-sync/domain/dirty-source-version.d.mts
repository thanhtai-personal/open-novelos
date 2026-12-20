export type DirtySourceVersion = {
  schemaVersion: 1;
  sourceRef: string;
  syncId: string | null;
  baselineContent: string | null;
  currentContent: string;
  markedAt: string;
  status: "DIRTY";
};

export function shouldTrackManualDirtySource(sourceRef: string): boolean;
export function createDirtySourceVersion(input: {
  sourceRef: string;
  syncId?: string | null;
  baselineContent?: string | null;
  currentContent: string;
  markedAt?: string;
}): DirtySourceVersion;
export function updateDirtySourceVersionCurrent(
  existing: DirtySourceVersion,
  currentContent: string,
  markedAt?: string,
): DirtySourceVersion;
export function shouldClearDirtySourceAfterAiSync(input: {
  dirty: DirtySourceVersion | null;
  consumedCurrentContent: string;
  currentSourceContent: string | null;
  syncedCloudContent: string | null;
  cloudSaveConfirmed: boolean;
}): boolean;
export function shouldClearDirtySourceAfterAuthorResolution(
  resolutionStatus: string,
): boolean;
