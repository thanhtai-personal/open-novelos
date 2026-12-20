import { validateOutlineChapterSpan } from '@server/root/modules/story-workflow/outline-chapter-span.policy';

const evidence = (stableId: string, count: number) => ({
  stableId,
  minimumPlausibleChapters: count,
  distinctChapterPremises: Array.from(
    { length: count },
    (_, index) =>
      'Distinct causal step ' +
      index +
      ': changed goal, resistance, consequence.',
  ),
});

describe('advisory causal scope without chapter quotas', () => {
  it('accepts an intentional one-chapter cold open', () => {
    expect(
      validateOutlineChapterSpan('ARC_OUTLINE', [{ stableId: 'cold' }], {
        chapterSpanEvidence: [evidence('cold', 1)],
      }),
    ).toBeNull();
  });

  it('accepts an arc spanning twenty chapters and missing legacy evidence', () => {
    expect(
      validateOutlineChapterSpan('ARC_OUTLINE', [{ stableId: 'long' }], {
        chapterSpanEvidence: [evidence('long', 20)],
      }),
    ).toBeNull();
    expect(
      validateOutlineChapterSpan('ARC_OUTLINE', [{ stableId: 'short' }], null),
    ).toBeNull();
  });

  it('detects repetition and records evidence, without creating filler', () => {
    const same = 'A repeated encounter with identical causal consequences.';
    expect(
      validateOutlineChapterSpan('ARC_OUTLINE', [{ stableId: 'repeat' }], {
        chapterSpanEvidence: [
          {
            stableId: 'repeat',
            minimumPlausibleChapters: 5,
            distinctChapterPremises: Array(5).fill(same),
          },
        ],
      }),
    ).toMatchObject({
      code: 'OUTLINE_SCOPE_THIN',
      details: {
        stableId: 'repeat',
        evidence: expect.arrayContaining([
          'repeated developments without new causal movement',
        ]),
      },
    });
  });

  it('diagnoses explicit thin causality for a single node, not its sibling', () => {
    expect(
      validateOutlineChapterSpan(
        'ARC_OUTLINE',
        [
          { stableId: 'good' },
          { stableId: 'thin', causalMovement: '', stateChange: '' },
        ],
        { chapterSpanEvidence: [evidence('good', 1)] },
      ),
    ).toMatchObject({
      code: 'OUTLINE_SCOPE_THIN',
      details: { stableId: 'thin' },
    });
  });

  it('supports explicit scope assessment and L7 chapter packaging', () => {
    expect(
      validateOutlineChapterSpan('ARC_OUTLINE', [{ stableId: 'thin' }], {
        chapterSpanEvidence: [{ stableId: 'thin', scopeAssessment: 'THIN' }],
      }),
    ).toMatchObject({ code: 'OUTLINE_SCOPE_THIN' });
    expect(
      validateOutlineChapterSpan('CHAPTER_OUTLINE', [{ stableId: 'l7-map' }], {
        chapterSpanEvidence: [{ stableId: 'l7-map', scopeRisk: 'THIN' }],
      }),
    ).toBeNull();
  });
});
