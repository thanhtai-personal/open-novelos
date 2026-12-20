import {
  feedbackRankingAdjustment,
  contextualRankingScore,
  motifOveruseRisk,
  motifRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';

describe('story resource ranking', () => {
  it('ranks matching Vietnamese terms higher', () => {
    expect(
      textRelevanceScore('tái ngộ bi thương', [
        'Cảnh tái ngộ bi thương nhưng không nói thẳng cảm xúc',
      ]),
    ).toBeGreaterThan(textRelevanceScore('tái ngộ bi thương', ['đấu giá']));
  });

  it('penalizes recently overused motifs', () => {
    const fresh = motifRankingScore({
      relevance: 0.9,
      usageCount: 0,
      lastUsedAt: null,
      warningThreshold: 3,
    });
    const repeated = motifRankingScore({
      relevance: 0.9,
      usageCount: 7,
      lastUsedAt: new Date().toISOString(),
      warningThreshold: 3,
    });
    expect(repeated).toBeLessThan(fresh);
    expect(motifOveruseRisk(7, 3)).toBe('HIGH');
  });

  it('keeps project feedback bounded and lets context improve relevance', () => {
    expect(feedbackRankingAdjustment(100, 0)).toBeLessThanOrEqual(0.15);
    expect(feedbackRankingAdjustment(0, 100)).toBeGreaterThanOrEqual(-0.2);
    expect(
      contextualRankingScore({
        semanticRelevance: 0.4,
        contextRelevance: 1,
        positiveFeedbackCount: 2,
        negativeFeedbackCount: 0,
      }),
    ).toBeGreaterThan(
      contextualRankingScore({
        semanticRelevance: 0.4,
        contextRelevance: 0,
        positiveFeedbackCount: 0,
        negativeFeedbackCount: 0,
      }),
    );
  });
});
