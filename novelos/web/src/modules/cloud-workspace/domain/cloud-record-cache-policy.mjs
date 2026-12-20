/**
 * Decide the smallest set of dependent Cloud caches invalidated after a
 * successful persisted mutation. No network access and no cache operations.
 */
export function cloudMutationCacheScope(record, action) {
  if (!record?.syncId || !record?.recordType) throw new Error('CLOUD_MUTATION_RECORD_REQUIRED');
  if (!['save', 'create', 'delete'].includes(action)) throw new Error('CLOUD_MUTATION_ACTION_INVALID');
  const kind = record.recordType;
  const subtype = record.subtype;
  return {
    family: kind,
    syncId: record.syncId,
    invalidateCounts: action !== 'save',
    invalidateTimeline: kind === 'DOCUMENT' && (subtype === 'CHAPTER' || subtype === 'TIMELINE'),
    invalidateGraph: ['DOCUMENT', 'PROJECT_DATA', 'ENTITY', 'IDEA', 'MOTIF', 'SKILL'].includes(kind),
  };
}
