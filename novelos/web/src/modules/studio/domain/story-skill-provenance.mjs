/** Return only records bound to the node's current content version. */
export function currentNodeSkillProvenance(node) {
  const versionId = node?.provenance?.contentVersionId ?? node?.provenance?.versionId;
  const entries = node?.data?.skillProvenance;
  if (typeof versionId !== 'string' || !Array.isArray(entries)) return [];
  return entries.filter((entry) => entry && typeof entry === 'object'
    && entry.contentVersionId === versionId
    && typeof entry.skillId === 'string'
    && typeof entry.skillName === 'string'
    && Number.isInteger(entry.skillVersion)
    && ['LOADED', 'APPLIED_REPORTED', 'EXECUTED'].includes(entry.usageStatus)
    && ['GENERATION', 'REVISION', 'CRITIQUE', 'VALIDATION'].includes(entry.usageStage));
}

export function currentNodeSkillCount(node) {
  return new Set(currentNodeSkillProvenance(node).map((entry) => entry.skillId)).size;
}
