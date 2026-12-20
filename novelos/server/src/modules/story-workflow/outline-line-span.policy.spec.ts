import { validateOutlineLineSpan } from '@server/root/modules/story-workflow/outline-line-span.policy';

const evidence = (stableId: string, count: number) => ({
  stableId,
  distinctLineDevelopments: Array.from(
    { length: count },
    (_, index) =>
      'Distinct line development ' +
      index +
      ': changed goal, resistance, consequence.',
  ),
});

describe('advisory causal scope without chapter quotas', () => {
  it('accepts an intentional one-chapter cold open', () => {
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'cold' }], {
        lineSpanEvidence: [evidence('cold', 1)],
      }),
    ).toBeNull();
  });

  it('accepts an arc spanning twenty chapters and missing legacy evidence', () => {
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'long' }], {
        lineSpanEvidence: [evidence('long', 20)],
      }),
    ).toBeNull();
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'short' }], null),
    ).toBeNull();
  });

  it('detects repetition and records evidence, without creating filler', () => {
    const same = 'A repeated encounter with identical causal consequences.';
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'repeat' }], {
        lineSpanEvidence: [
          {
            stableId: 'repeat',
            distinctLineDevelopments: Array(5).fill(same),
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
      validateOutlineLineSpan(
        'ARC_OUTLINE',
        [
          { stableId: 'good' },
          { stableId: 'thin', causalMovement: '', stateChange: '' },
        ],
        { lineSpanEvidence: [evidence('good', 1)] },
      ),
    ).toMatchObject({
      code: 'OUTLINE_SCOPE_THIN',
      details: { stableId: 'thin' },
    });
  });

  it('reads the legacy chapterSpanEvidence key only as a fallback', () => {
    const same = 'A repeated encounter with identical causal consequences.';
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'legacy' }], {
        chapterSpanEvidence: [
          {
            stableId: 'legacy',
            distinctChapterPremises: Array(5).fill(same),
          },
        ],
      }),
    ).toMatchObject({
      code: 'OUTLINE_SCOPE_THIN',
      details: {
        stableId: 'legacy',
        evidence: expect.arrayContaining([
          'repeated developments without new causal movement',
        ]),
      },
    });
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'legacy' }], {
        lineSpanEvidence: [evidence('legacy', 2)],
        chapterSpanEvidence: [
          {
            stableId: 'legacy',
            distinctChapterPremises: Array(5).fill(same),
          },
        ],
      }),
    ).toBeNull();
  });

  it('supports explicit scope assessment and L7 chapter packaging', () => {
    expect(
      validateOutlineLineSpan('ARC_OUTLINE', [{ stableId: 'thin' }], {
        lineSpanEvidence: [{ stableId: 'thin', scopeAssessment: 'THIN' }],
      }),
    ).toMatchObject({ code: 'OUTLINE_SCOPE_THIN' });
    expect(
      validateOutlineLineSpan('CHAPTER_OUTLINE', [{ stableId: 'l7-map' }], {
        lineSpanEvidence: [{ stableId: 'l7-map', scopeRisk: 'THIN' }],
      }),
    ).toBeNull();
  });
});
