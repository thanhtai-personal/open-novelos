const SCORE_FIELDS = [
  'characterTruth', 'agency', 'worldAutonomy', 'causalDensity', 'readerPull',
  'surpriseInevitability', 'progressionIntegrity', 'longTermGenerativity',
  'residueQuality', 'canonSafety',
];

function sessionFromResult(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return null;
  if (result.schemaVersion === 'living-outline/v1') return result;
  const nested = result.livingOutlineSession;
  return nested && typeof nested === 'object' && nested.schemaVersion === 'living-outline/v1' ? nested : null;
}

export function latestLivingOutlineSession(jobs) {
  return [...(Array.isArray(jobs) ? jobs : [])]
    .filter((job) => job?.status === 'completed')
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    .map((job) => sessionFromResult(job.result))
    .find(Boolean) ?? null;
}

export function candidateAverageScore(evaluation) {
  const values = SCORE_FIELDS.map((field) => Number(evaluation?.[field])).filter(Number.isFinite);
  if (!values.length) return 0;
  return Number((values.reduce((sum, score) => sum + score, 0) / values.length).toFixed(1));
}
