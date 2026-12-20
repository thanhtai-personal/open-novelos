import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

describe('story database conflict mapping', () => {
  it('maps duplicate motif proposals to a reuse instruction', () => {
    const error = mapStoryDatabaseError({
      message: 'MOTIF_REUSE_REQUIRED:d0ad992f-0699-5ca5-8576-82b777d32583',
    });

    expect(error.getResponse()).toMatchObject({
      code: 'MOTIF_REUSE_REQUIRED',
      details: {
        existingMotifId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      },
    });
  });

  it('preserves canon coverage errors and gives the author a recovery step', () => {
    const incomplete = mapStoryDatabaseError({
      message: 'CANON_COVERAGE_INCOMPLETE',
    });
    const stale = mapStoryDatabaseError({ message: 'CANON_COVERAGE_STALE' });

    expect(incomplete.getStatus()).toBe(400);
    expect(incomplete.getResponse()).toMatchObject({
      code: 'CANON_COVERAGE_INCOMPLETE',
      details: { requiredNextAction: expect.stringContaining('reload') },
    });
    expect(stale.getStatus()).toBe(409);
    expect(stale.getResponse()).toMatchObject({
      code: 'CANON_COVERAGE_STALE',
      details: { requiredNextAction: expect.stringContaining('rebase') },
    });
  });

  it('explains how to recover an AI outline blocked for chapter-shaped ARC nodes', () => {
    const error = mapStoryDatabaseError({
      message: 'OUTLINE_DOCUMENT_ROLE_MISMATCH',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH',
      details: {
        requiredNextAction: expect.stringContaining('CHAPTER_OUTLINE'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('explains how to recover a chapter map whose approved arc source changed', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED',
      details: {
        requiredNextAction: expect.stringContaining('CURRENT'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('explains a chapter map whose refinements do not reach its selected arc', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
      details: {
        requiredNextAction: expect.stringContaining('refinesFrom'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('explains how to repair an outline hierarchy rejected during delegated approval', () => {
    const error = mapStoryDatabaseError({ message: 'OUTLINE_UNITS_INVALID' });
    expect(error.getResponse()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        requiredNextAction: expect.stringContaining('parentId'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('explains why a delegated refinement with an unmatched parent reference was rejected', () => {
    const error = mapStoryDatabaseError({
      message: 'REFINEMENT_REFERENCES_INCOMPLETE',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'REFINEMENT_REFERENCES_INCOMPLETE',
      details: {
        requiredNextAction: expect.stringContaining('refinesFrom'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('instructs AI to repair the current graph instead of recreating an approved chapter map', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'CHAPTER_GRAPH_RECOVERY_FAILED',
      details: {
        requiredNextAction: expect.stringContaining('graph rebuild'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('reports an ownerless project as requiring authorized ownership, not outline edits', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_GRAPH_RECOVERY_OWNER_REQUIRED',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'CHAPTER_GRAPH_RECOVERY_UNAVAILABLE',
      details: { requiredNextAction: expect.stringContaining('owner') },
    });
  });

  it('explains why AI cannot write before missing chapter graph nodes can be rebuilt', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_GRAPH_DRAFT_REQUIRED',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        requiredNextAction: expect.stringContaining('Draft'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('does not choose between duplicate current Draft chapter lists for AI graph repair', () => {
    const error = mapStoryDatabaseError({
      message: 'CHAPTER_GRAPH_DRAFT_AMBIGUOUS',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        requiredNextAction: expect.stringContaining('Draft'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('guides AI to revalidate the final author-edited chapter Raw before delegated approval', () => {
    const error = mapStoryDatabaseError({
      message: 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        requiredNextAction: expect.stringContaining('Critic'),
        authorDirectWritingBlocked: false,
      },
    });
  });

  it('explains that AI continuation cannot remove author Working prose', () => {
    const error = mapStoryDatabaseError({
      message: 'AUTHOR_WORKING_CONTENT_NOT_PRESERVED',
    });
    expect(error.getResponse()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: {
        requiredNextAction: expect.stringContaining('Working'),
        authorDirectWritingBlocked: false,
      },
    });
  });
});
