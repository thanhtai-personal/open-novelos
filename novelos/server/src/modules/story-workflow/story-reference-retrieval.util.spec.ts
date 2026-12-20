import {
  adjustedReferenceRelevance,
  buildReferenceQuery,
  CRITIC_REFERENCE_REUSE_CHECKS,
  normalizeReferenceStage,
  recentSimilarityScore,
  referenceFallbackPlan,
  referenceStagePolicy,
  REVISER_REFERENCE_PRIORITY,
} from '@server/root/modules/story-workflow/story-reference-retrieval.util';

describe('story reference retrieval policy', () => {
  it('routes planning, writing, critic and reviser to focused library scopes', () => {
    expect(referenceStagePolicy('SCENE_PLANNER')).toMatchObject({
      includeIdeas: true,
      includeMotifs: true,
      includeSceneDescriptions: false,
    });
    expect(referenceStagePolicy('WRITER')).toMatchObject({
      includeIdeas: true,
      includeMotifs: true,
      includeSceneDescriptions: true,
    });
    expect(referenceStagePolicy('CRITIC')).toMatchObject({
      includeSkills: true,
      includeIdeas: false,
      includeMotifs: false,
      includeSceneDescriptions: false,
    });
    expect(referenceStagePolicy('REVISER').includeSceneDescriptions).toBe(true);
  });

  it('infers workflow stage without breaking callers that omit stage', () => {
    expect(
      normalizeReferenceStage({ taskType: 'scene_plan', query: 'mưa đêm' }),
    ).toBe('SCENE_PLANNER');
    expect(
      normalizeReferenceStage({ taskType: 'critic_prose', query: 'mưa đêm' }),
    ).toBe('CRITIC');
    expect(
      normalizeReferenceStage({ taskType: 'revision', query: 'mưa đêm' }),
    ).toBe('REVISER');
    expect(
      normalizeReferenceStage({ taskType: 'write', query: 'mưa đêm' }),
    ).toBe('WRITER');
  });

  it('includes scene intent, facets, characters, setting and revision issue in retrieval query', () => {
    const query = buildReferenceQuery({
      taskType: 'revision',
      query: 'đối đầu',
      sceneIntent: 'ép nhân vật phải chọn phe',
      writingFacets: ['dialogue', 'psychological'],
      characters: ['Linh', 'Minh'],
      setting: 'đại điện giữa mưa',
      issueTypes: ['REPEATED_GESTURE'],
      requestReason: 'thay action beat đã dùng gần đây',
    });
    expect(query).toContain('ép nhân vật phải chọn phe');
    expect(query).toContain('dialogue');
    expect(query).toContain('Linh');
    expect(query).toContain('đại điện giữa mưa');
    expect(query).toContain('REPEATED_GESTURE');
  });

  it('penalizes recent semantic reuse while allowing declared recurring motifs', () => {
    expect(
      recentSimilarityScore('mưa lạnh quất lên mái ngói', [
        'mưa lạnh quất lên mái ngói',
      ]),
    ).toBeGreaterThanOrEqual(0.8);

    const accidental = adjustedReferenceRelevance({
      relevance: 0.9,
      similarityToRecent: 0.85,
      recentlyUsed: true,
      intentionallyRecurring: false,
    });
    const intentional = adjustedReferenceRelevance({
      relevance: 0.9,
      similarityToRecent: 0.1,
      recentlyUsed: true,
      intentionallyRecurring: true,
    });
    expect(accidental).toBeLessThan(intentional);
    expect(intentional).toBeCloseTo(0.9);
  });

  it('falls back in Internal Library -> Project Sources -> Web order without changing canon', () => {
    const fallback = referenceFallbackPlan([]);
    expect(fallback.needsFallback).toBe(true);
    expect(fallback.order).toEqual([
      'INTERNAL_LIBRARY',
      'PROJECT_SOURCES',
      'WEB_REFERENCE',
    ]);
    expect(fallback.referenceOnly).toBe(true);
    expect(fallback.canonMutation).toBe(
      'FORBIDDEN_WITHOUT_EXPLICIT_OWNER_UPDATE',
    );
  });

  it('exposes the requested Critic checks and Reviser priority', () => {
    expect(CRITIC_REFERENCE_REUSE_CHECKS).toContain(
      'NEAR_VERBATIM_LIBRARY_COPY',
    );
    expect(CRITIC_REFERENCE_REUSE_CHECKS).toContain(
      'SCENE_TOO_SIMILAR_TO_RECENT_PROSE_OR_REFERENCE',
    );
    expect(REVISER_REFERENCE_PRIORITY).toEqual([
      'TRANSFORM_EXISTING_EXPRESSION',
      'RETRIEVE_ALTERNATE_CANDIDATE',
      'COMBINE_MULTIPLE_REFERENCES',
      'CREATE_FROM_CURRENT_CONTEXT',
    ]);
  });
});
