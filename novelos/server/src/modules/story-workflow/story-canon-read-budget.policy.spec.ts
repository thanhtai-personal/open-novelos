import {
  CANON_READ_BUDGET,
  selectCanonRoutingPlan,
} from '@server/root/modules/story-workflow/story-canon-read-budget.policy';

function route(
  id: string,
  sourcePath: string,
  metadata: Record<string, unknown> = {},
) {
  return {
    document: {
      id,
      document_type: 'CANON',
      metadata_json: { sourcePath, ...metadata },
    },
    version: {
      id: `${id}-version`,
      version_number: 1,
      status: 'APPROVED',
      content_md: '',
      content_json: null,
    },
  };
}

describe('story canon read budget policy', () => {
  it('requires one deterministic routing anchor instead of every routing file', () => {
    const plan = selectCanonRoutingPlan([
      route('canon-readme', 'canon/README.md'),
      route('outline-readme', 'canon/05-dan-y/README.md'),
      route('source-index', 'canon/INDEX_TRA_CUU_SOURCE.md'),
    ]);

    expect(plan.required.map(({ document }) => document.id)).toEqual([
      'source-index',
    ]);
    expect(plan.deferred.map(({ document }) => document.id)).toEqual([
      'canon-readme',
      'outline-readme',
    ]);
    expect(plan.budget).toEqual(CANON_READ_BUDGET);
  });

  it('lets an explicit primary routing owner override path conventions', () => {
    const plan = selectCanonRoutingPlan([
      route('source-index', 'canon/INDEX_TRA_CUU_SOURCE.md'),
      route('custom-primary', 'canon/routes/current.md', {
        canonRouting: true,
        primaryCanonRouting: true,
      }),
    ]);

    expect(plan.required.map(({ document }) => document.id)).toEqual([
      'custom-primary',
    ]);
  });
});
