function normalize(value: string): string {
  return value
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(value: string): string[] {
  return Array.from(
    new Set(
      normalize(value)
        .split(' ')
        .filter((token) => token.length >= 2),
    ),
  );
}

export function textRelevanceScore(
  query: string,
  fields: Array<string | null | undefined>,
): number {
  const queryTokens = tokens(query);
  if (!queryTokens.length) return 0;
  const haystack = normalize(fields.filter(Boolean).join(' '));
  let matched = 0;
  let exactBoost = 0;
  for (const token of queryTokens) {
    if (haystack.includes(token)) matched += 1;
  }
  const normalizedQuery = normalize(query);
  if (normalizedQuery.length >= 3 && haystack.includes(normalizedQuery)) {
    exactBoost = 0.25;
  }
  return Math.min(1, matched / queryTokens.length + exactBoost);
}

export function motifRecencyPenalty(lastUsedAt: string | null): number {
  if (!lastUsedAt) return 0;
  const ageMs = Date.now() - new Date(lastUsedAt).getTime();
  if (!Number.isFinite(ageMs) || ageMs < 0) return 0;
  const days = ageMs / 86_400_000;
  if (days <= 7) return 0.45;
  if (days <= 30) return 0.25;
  if (days <= 90) return 0.1;
  return 0;
}

export function motifOveruseRisk(
  usageCount: number,
  warningThreshold: number,
): 'LOW' | 'MEDIUM' | 'HIGH' {
  if (usageCount >= warningThreshold * 2) return 'HIGH';
  if (usageCount >= warningThreshold) return 'MEDIUM';
  return 'LOW';
}

export function motifRankingScore(input: {
  relevance: number;
  usageCount: number;
  lastUsedAt: string | null;
  warningThreshold: number;
}): number {
  const recencyPenalty = motifRecencyPenalty(input.lastUsedAt);
  const overusePenalty =
    motifOveruseRisk(input.usageCount, input.warningThreshold) === 'HIGH'
      ? 0.3
      : input.usageCount >= input.warningThreshold
        ? 0.12
        : 0;
  return Math.max(0, input.relevance - recencyPenalty - overusePenalty);
}

export function feedbackRankingAdjustment(
  positiveFeedbackCount: number,
  negativeFeedbackCount: number,
): number {
  const approvalBoost = Math.min(
    0.15,
    Math.log1p(Math.max(0, positiveFeedbackCount)) * 0.04,
  );
  const rejectionPenalty = Math.min(
    0.2,
    Math.log1p(Math.max(0, negativeFeedbackCount)) * 0.06,
  );
  return approvalBoost - rejectionPenalty;
}

export function contextualRankingScore(input: {
  semanticRelevance: number;
  contextRelevance: number;
  positiveFeedbackCount: number;
  negativeFeedbackCount: number;
  structuralAdjustment?: number;
}): number {
  const score =
    input.semanticRelevance * 0.75 +
    input.contextRelevance * 0.25 +
    feedbackRankingAdjustment(
      input.positiveFeedbackCount,
      input.negativeFeedbackCount,
    ) +
    (input.structuralAdjustment ?? 0);
  return Math.max(0, Math.min(1, score));
}
