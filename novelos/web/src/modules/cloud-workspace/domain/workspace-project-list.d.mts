export function mergeWorkspaceProjectSources<TLocal, TCloud>(
  localProjects: TLocal[],
  cloudProjects: TCloud[],
): Array<TLocal | TCloud>;
