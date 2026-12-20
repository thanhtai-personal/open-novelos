export function isAuthoringWorkspaceQueryEnabled(projectId, chapter) {
  return Boolean(String(projectId ?? '').trim()) && Number.isInteger(chapter) && chapter > 0;
}

export function shouldRetryAuthoringWorkspaceQuery() {
  return false;
}


export function resolveAuthorChapterSelection(selectedChapter, rows = []) {
  const selected = Number(selectedChapter ?? 0);
  if (Number.isInteger(selected) && selected > 0) return selected;
  const first = rows.find((row) => Number.isInteger(Number(row?.chapter)) && Number(row.chapter) > 0);
  return first ? Number(first.chapter) : 1;
}

export function resolveAuthorEditorLoadState({
  registryPending,
  chapterCount,
  workspacePending,
  hasWorkspace,
  hasError,
}) {
  if (hasError && !hasWorkspace) return 'error';
  if (registryPending && !hasWorkspace) return 'loading';
  if (hasWorkspace) return 'ready';
  return workspacePending ? 'loading' : 'error';
}

export function authoringWorkspaceIdentity(projectId, workspace) {
  const normalizedProjectId = String(projectId ?? '').trim();
  const chapter = Number(workspace?.chapter ?? 0);
  const draftPath = String(workspace?.draftPath ?? '').trim();
  if (!normalizedProjectId || !Number.isInteger(chapter) || chapter <= 0 || !draftPath) return '';
  return `${normalizedProjectId}::${chapter}::${draftPath}`;
}
