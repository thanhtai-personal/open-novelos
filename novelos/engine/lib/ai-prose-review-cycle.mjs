export const MINIMUM_AI_CRITIC_REVISER_CYCLES = 0;
export const DEFAULT_AI_MAX_REVISION_PASSES = 1;
export const MAX_AI_REVISION_PASSES = 6;

/** Revision budget, not a mandatory cycle quota. */
export function maxAiCriticReviserPasses(configuredValue) {
  if (configuredValue === undefined || configuredValue === null || configuredValue === '') {
    return DEFAULT_AI_MAX_REVISION_PASSES;
  }
  const configured = Number(configuredValue);
  return Number.isFinite(configured)
    ? Math.max(0, Math.min(MAX_AI_REVISION_PASSES, Math.floor(configured)))
    : DEFAULT_AI_MAX_REVISION_PASSES;
}

/** Backward-compatible alias for older runtime integrations. */
export const requiredAiCriticReviserCycles = maxAiCriticReviserPasses;

export function needsAiProseRevision(critic) {
  return critic?.pass === false ||
    (Array.isArray(critic?.issues) && critic.issues.some(issue => String(issue ?? '').trim())) ||
    ['high', 'critical'].includes(String(critic?.severity ?? '').toLowerCase());
}

export function proseReviewCycleEvidence({ cycle, critic } = {}) {
  const cycleNumber = Number(cycle);
  if (!Number.isInteger(cycleNumber) || cycleNumber < 1) {
    throw new Error('AI prose review cycle must be a positive integer.');
  }
  const issues = Array.isArray(critic?.issues) ? critic.issues.map(String).filter(Boolean) : [];
  const strengths = Array.isArray(critic?.strengths) ? critic.strengths.map(String).filter(Boolean) : [];
  const diagnosisSummary = issues.join('; ')
    || strengths.join('; ')
    || (critic?.pass ? 'Critic found no blocking issue; reviser performed a preservation pass.' : 'Critic requested a prose revision.');
  return {
    criticMode: 'DIAGNOSE',
    reviserMode: 'REWRITE',
    inputVersion: `V${cycleNumber - 1}`,
    outputVersion: `V${cycleNumber}`,
    diagnosisSummary,
    rewriteApplied: true,
  };
}
