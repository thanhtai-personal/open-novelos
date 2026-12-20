export type LocalReviewSourceMapping = {
  syncId: string;
  cloudId?: string;
  localPath?: string;
};

export function findLocalMappingForCloudTarget<T extends LocalReviewSourceMapping>(
  mappings: Record<string, T>,
  targetId: string,
): T | null;
