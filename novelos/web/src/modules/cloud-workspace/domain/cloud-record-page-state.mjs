/**
 * A cursor belongs to a single project, tab, sort order and search filter.
 * @typedef {{ scopeKey: string, cursors: Array<string | null> }} CloudRecordPageState
 */
/** @param {CloudRecordPageState} state @param {string} scopeKey @returns {Array<string | null>} */
export function pageCursorsForScope(state, scopeKey) {
  return state.scopeKey === scopeKey ? state.cursors : [null];
}

/**
 * Page query keys differ only at cursor index 7 within one authorized scope.
 * @param {readonly unknown[] | undefined} previousKey
 * @param {readonly unknown[]} nextKey
 */
export function sameRecordPageScope(previousKey, nextKey) {
  return previousKey?.length === nextKey.length
    && previousKey.every((value, index) => index === 7 || value === nextKey[index]);
}

/**
 * Keep the Explorer shell mounted between pages of the same authorized result
 * set. Do not reuse rows from another project or filter as visible results.
 * @param {readonly unknown[] | undefined} previousKey
 * @param {readonly unknown[]} nextKey
 */
export function sameResourceExplorerPageScope(previousKey, nextKey) {
  if (previousKey?.length !== 5 || nextKey.length !== 5) return false;
  if (previousKey.slice(0, 4).some((value, index) => value !== nextKey[index])) return false;
  const previous = previousKey[4];
  const next = nextKey[4];
  if (!previous || !next || typeof previous !== "object" || typeof next !== "object") return false;
  const fields = ["view", "pageSize", "q", "recordType", "category", "status",
    "tag", "format", "scope", "group", "sort"];
  return fields.every((field) => previous[field] === next[field]);
}

/**
 * Do not replace unsaved edits on a background revision refresh.
 * Switching owners is an explicit navigation guarded by the editor.
 * @param {{key:string,body:string} | null} previous
 * @param {string} recordKey
 * @param {string} currentDraft
 */
export function shouldRefreshCloudDraft(previous, recordKey, currentDraft) {
  return !previous || previous.key !== recordKey || currentDraft === previous.body;
}
