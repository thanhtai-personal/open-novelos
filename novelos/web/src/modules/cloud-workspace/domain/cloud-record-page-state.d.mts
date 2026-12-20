export type CloudRecordPageState = {
  scopeKey: string;
  cursors: (string | null)[];
};

export function pageCursorsForScope(
  state: CloudRecordPageState,
  scopeKey: string,
): (string | null)[];

export function sameRecordPageScope(
  previousKey: readonly unknown[] | undefined,
  nextKey: readonly unknown[],
): boolean;

export function sameResourceExplorerPageScope(
  previousKey: readonly unknown[] | undefined,
  nextKey: readonly unknown[],
): boolean;

export function shouldRefreshCloudDraft(
  previous: { key: string; body: string } | null,
  recordKey: string,
  currentDraft: string,
): boolean;
