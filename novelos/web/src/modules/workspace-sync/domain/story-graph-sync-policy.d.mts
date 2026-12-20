export function shouldSyncStoryGraph(input: {
  direction: string;
  localSaveSourceRefs?: string[];
  includeStoryGraph?: boolean;
  hasConflicts?: boolean;
  hasPartial?: boolean;
}): boolean;
