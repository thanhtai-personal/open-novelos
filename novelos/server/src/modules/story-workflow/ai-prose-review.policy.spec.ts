import { createHash } from 'node:crypto';
import { validateAiProseReview } from '@server/root/modules/story-workflow/ai-prose-review.policy';

const cycle = (n: number) => ({
  criticMode: 'DIAGNOSE',
  reviserMode: 'REWRITE',
  inputVersion: `V${n - 1}`,
  outputVersion: `V${n}`,
  diagnosisSummary: `issues ${n}`,
  rewriteApplied: true,
});

describe('validateAiProseReview', () => {
  it('requires a changing prose snapshot for each cycle and the exact submitted final text', () => {
    const review = {
      cycles: [cycle(1), cycle(2), cycle(3)],
      proseVersions: ['draft', 'draft one', 'draft two', 'final'],
    };
    expect(validateAiProseReview(review, 'final').proseVersions).toHaveLength(
      4,
    );
    expect(() =>
      validateAiProseReview(
        { ...review, proseVersions: ['draft', 'draft', 'draft two', 'final'] },
        'final',
      ),
    ).toThrow(/must change/);
    expect(() => validateAiProseReview(review, 'different final')).toThrow(
      /must match/,
    );
    expect(() =>
      validateAiProseReview({ cycles: review.cycles }, 'final'),
    ).toThrow(/proseVersions/);
  });
  it('retains legacy ordered three-pass evidence', () => {
    expect(
      validateAiProseReview({
        cycles: [cycle(1), cycle(2), cycle(3)],
        publicationReady: true,
        criticalIssuesRemaining: [],
      }),
    ).toMatchObject({
      minimumCycles: 0,
      publicationReady: true,
    });
  });

  it('rejects three reviews without real rewrites', () => {
    expect(() =>
      validateAiProseReview({
        cycles: [cycle(1), { ...cycle(2), rewriteApplied: false }, cycle(3)],
      }),
    ).toThrow(/actual rewrite/);
  });

  it('blocks publication readiness when critical issues remain', () => {
    expect(() =>
      validateAiProseReview({
        cycles: [cycle(1), cycle(2), cycle(3)],
        publicationReady: true,
        criticalIssuesRemaining: ['POV break'],
      }),
    ).toThrow(/blocked/);
  });

  it('validates all explicitly supplied rewrites without an arbitrary minimum', () => {
    expect(
      validateAiProseReview({
        cycles: [cycle(1), cycle(2), cycle(3), cycle(4)],
        criticalIssuesRemaining: [],
      }).cycles,
    ).toHaveLength(4);
    expect(() =>
      validateAiProseReview({
        cycles: [
          cycle(1),
          cycle(2),
          cycle(3),
          { ...cycle(4), rewriteApplied: false },
        ],
      }),
    ).toThrow(/actual rewrite/);
  });

  it('rejects extra review cycles that restart or skip the draft version chain', () => {
    expect(() =>
      validateAiProseReview({
        cycles: [cycle(1), cycle(2), cycle(3), cycle(3)],
      }),
    ).toThrow(/V3.*V4/);
  });
});

describe('adaptive prose review evidence', () => {
  const finalCritic = {
    mode: 'DIAGNOSE',
    pass: true,
    severity: 'none',
    issues: [],
  };
  it('permits no rewrite for a clean diagnosis', () => {
    expect(
      validateAiProseReview(
        {
          cycles: [],
          proseVersions: ['Already polished.'],
          finalCritic,
          publicationReady: true,
          criticalIssuesRemaining: [],
        },
        'Already polished.',
      ),
    ).toMatchObject({ cycles: [], minimumCycles: 0, publicationReady: true });
  });
  it('validates one real rewrite and matches its submitted final prose', () => {
    expect(
      validateAiProseReview(
        {
          cycles: [cycle(1)],
          proseVersions: ['Draft.', 'Revised.'],
          finalCritic,
        },
        'Revised.',
      ).cycles,
    ).toHaveLength(1);
    expect(() =>
      validateAiProseReview(
        {
          cycles: [cycle(1)],
          proseVersions: ['Draft.', 'Draft.'],
          finalCritic,
        },
        'Draft.',
      ),
    ).toThrow(/must change/);
  });
  it('rejects missing diagnosis and false readiness despite no rewrites', () => {
    expect(() =>
      validateAiProseReview(
        {
          cycles: [],
          proseVersions: ['Draft.'],
        },
        'Draft.',
      ),
    ).toThrow(/finalCritic/);
    expect(() =>
      validateAiProseReview(
        {
          cycles: [],
          proseVersions: ['Draft.'],
          finalCritic: { ...finalCritic, pass: false, issues: ['POV drift'] },
          publicationReady: true,
          criticalIssuesRemaining: [],
        },
        'Draft.',
      ),
    ).toThrow(/blocked/);
  });
});

describe('Plan 02 — optional last-craft evidence must match final prose', () => {
  const hash = (text: string) =>
    createHash('sha256').update(text).digest('hex');
  const finalCritic = {
    mode: 'DIAGNOSE',
    pass: true,
    issues: [],
    severity: 'none',
  };
  it('accepts exact final hash without fabricating a revision', () => {
    const prose = 'Hắn nhìn cơn mưa.';
    const submitted = {
      cycles: [],
      proseVersions: [prose],
      finalCritic,
      vietnameseFinal: {
        stage: 'VIETNAMESE_FINAL',
        mode: 'POLISH',
        inputHash: hash(prose),
        outputHash: hash(prose),
        no_material_change: true,
        changedSpans: [],
      },
    };
    expect(validateAiProseReview(submitted, prose)).toMatchObject({
      vietnameseFinal: { stage: 'VIETNAMESE_FINAL', no_material_change: true },
    });
    expect(() => validateAiProseReview(submitted, 'Văn bản khác.')).toThrow(
      /must match|output hash/u,
    );
  });
  it('rejects invalid or forged polish provenance', () => {
    const prose = 'Lâm Tam Sơn đứng im.';
    const review = {
      cycles: [],
      proseVersions: [prose],
      finalCritic,
      vietnameseFinal: {
        stage: 'VIETNAMESE_FINAL',
        mode: 'POLISH',
        inputHash: hash('draft'),
        outputHash: hash('different'),
        no_material_change: false,
      },
    };
    expect(() => validateAiProseReview(review, prose)).toThrow(/output hash/u);
    expect(() =>
      validateAiProseReview(
        {
          ...review,
          vietnameseFinal: {
            ...review.vietnameseFinal,
            no_material_change: true,
          },
        },
        prose,
      ),
    ).toThrow(/contradictory/u);
  });
});

describe('GPT plugin creative trade-off review', () => {
  const prose = 'Hắn nhìn xác em trai. Không khóc. Nhặt kiếm lên.';
  const finding = 'Emotion is not explained explicitly';
  const critic = {
    mode: 'DIAGNOSE',
    pass: false,
    severity: 'minor',
    issues: [finding],
  };
  const tradeoff = {
    finding,
    excerpt: 'Không khóc.',
    rationale: 'Intentional silence preserves character voice.',
    cost: 'Some readers may not immediately understand the grief.',
  };
  const source = {
    cycles: [],
    proseVersions: [prose],
    finalCritic: critic,
    criticalIssuesRemaining: [],
    acceptedTradeoffs: [tradeoff],
    publicationReady: true,
    qualityDisposition: 'READY_WITH_TRADEOFFS',
  };

  it('retains a non-blocking finding honestly without manufacturing a clean PASS', () => {
    const checked = validateAiProseReview(source, prose);
    expect(checked.qualityDisposition).toBe('READY_WITH_TRADEOFFS');
    expect(checked.publicationReady).toBe(true);
    expect(checked.finalCritic).toMatchObject({
      pass: false,
      issues: [finding],
    });
  });
  it('never accepts undocumented, nonmatching, duplicate or fabricated tradeoffs', () => {
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          acceptedTradeoffs: [],
          qualityDisposition: 'NEEDS_REVIEW',
        },
        prose,
      ),
    ).toThrow(/blocked/);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          acceptedTradeoffs: [
            {
              ...tradeoff,
              excerpt: 'A passage not present',
            },
          ],
        },
        prose,
      ),
    ).toThrow(/quote/);
    expect(() =>
      validateAiProseReview(
        { ...source, acceptedTradeoffs: [tradeoff, tradeoff] },
        prose,
      ),
    ).toThrow(/exactly one/);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          acceptedTradeoffs: [
            {
              ...tradeoff,
              finding: 'invented bug',
            },
          ],
        },
        prose,
      ),
    ).toThrow(/exactly one/);
    expect(() =>
      validateAiProseReview(
        { ...source, finalCritic: { ...critic, pass: true } },
        prose,
      ),
    ).toThrow(/pass=false/);
  });
  it('will not waive material integrity defects even if a client labels them creative', () => {
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          finalCritic: {
            ...critic,
            severity: 'critical',
            issues: ['POV knows a canon-locked secret'],
          },
          acceptedTradeoffs: [
            { ...tradeoff, finding: 'POV knows a canon-locked secret' },
          ],
        },
        prose,
      ),
    ).toThrow(/Critical integrity defects|Major artistic tradeoffs/);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          finalCritic: {
            ...critic,
            severity: 'major',
            issues: ['POV knows a canon-locked secret'],
          },
          acceptedTradeoffs: [],
          criticalIssuesRemaining: [],
          qualityDisposition: 'NEEDS_REVIEW',
        },
        prose,
      ),
    ).toThrow(/blocked/);
  });
  it('does not conflate a major artistic choice with an integrity contradiction', () => {
    const majorFinding = 'The intentionally clipped cadence is unusual.';
    const literaryCritic = {
      mode: 'DIAGNOSE',
      pass: false,
      severity: 'major',
      issues: [majorFinding],
      issueKinds: { [majorFinding]: 'ARTISTIC' },
    };
    const review = validateAiProseReview(
      {
        ...source,
        finalCritic: literaryCritic,
        acceptedTradeoffs: [{ ...tradeoff, finding: majorFinding }],
      },
      prose,
    );
    expect(review.qualityDisposition).toBe('READY_WITH_TRADEOFFS');
    expect(review.publicationReady).toBe(true);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          finalCritic: {
            ...literaryCritic,
            issueKinds: { [majorFinding]: 'INTEGRITY' },
          },
          acceptedTradeoffs: [{ ...tradeoff, finding: majorFinding }],
        },
        prose,
      ),
    ).toThrow(/non-integrity/);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          finalCritic: {
            ...literaryCritic,
            issueKinds: { [majorFinding]: 'INTEGRITY' },
          },
          acceptedTradeoffs: [],
          publicationReady: false,
          qualityDisposition: 'NEEDS_REVIEW',
        },
        prose,
      ),
    ).toThrow(/qualityDisposition/);
  });
  it('allows RAW storage without asserting publication readiness', () => {
    const saved = validateAiProseReview(
      {
        ...source,
        acceptedTradeoffs: [],
        publicationReady: false,
        qualityDisposition: 'NEEDS_REVIEW',
      },
      prose,
    );
    expect(saved.publicationReady).toBe(false);
    expect(saved.qualityDisposition).toBe('NEEDS_REVIEW');
  });
  it('persists independently evidenced Writing Evaluation dimensions without a synthetic global PASS', () => {
    const reviewed = validateAiProseReview(
      {
        ...source,
        writingEvaluation: {
          dimensions: [
            {
              facet: 'characterVoice',
              assessment: 'STRENGTH',
              observation: 'Silence emphasizes emotional restraint.',
              excerpt: 'Không khóc.',
            },
            {
              facet: 'readerClarity',
              assessment: 'TRADEOFF',
              observation:
                'The unspoken grief asks readers to infer motivation.',
              excerpt: 'Hắn nhìn xác em trai.',
            },
          ],
        },
      },
      prose,
    );
    expect(reviewed.writingEvaluation).toMatchObject({
      evidenceAuthority: 'CLIENT_SELF_REPORTED',
      dimensions: [
        { facet: 'characterVoice', assessment: 'STRENGTH' },
        { facet: 'readerClarity', assessment: 'TRADEOFF' },
      ],
    });
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          writingEvaluation: {
            dimensions: [
              {
                facet: 'voice',
                assessment: 'STRENGTH',
                observation: 'Nice prose',
                excerpt: 'A fabricated evidence quote',
              },
            ],
          },
        },
        prose,
      ),
    ).toThrow(/authentic prose evidence/);
    expect(() =>
      validateAiProseReview(
        { ...source, writingEvaluation: { dimensions: [] } },
        prose,
      ),
    ).toThrow(/1-12/);
  });
  it('records a rejected candidate without adding fabricated V1 or cycles', () => {
    const reviewed = validateAiProseReview(
      {
        ...source,
        candidateComparisons: [
          {
            fromVersion: 'V0',
            candidateMd: 'Hắn òa khóc và ôm xác em.',
            decision: 'KEEP_ORIGINAL',
            rationale: 'The candidate flattens intentional reserve.',
            regressions: ['Character voice changes'],
          },
        ],
      },
      prose,
    );
    expect(reviewed.cycles).toHaveLength(0);
    expect(reviewed.proseVersions).toEqual([prose]);
    expect(reviewed.candidateComparisons).toHaveLength(1);
    expect(() =>
      validateAiProseReview(
        {
          ...source,
          candidateComparisons: [
            {
              fromVersion: 'V0',
              candidateMd: prose,
              decision: 'KEEP_ORIGINAL',
              rationale: 'Same text',
              regressions: [],
            },
          ],
        },
        prose,
      ),
    ).toThrow(/distinct candidate/);
  });
  it('requires a retained rewrite to match its accepted comparison', () => {
    const revision = 'Hắn nhìn xác em trai, rồi nhặt kiếm lên.';
    expect(
      validateAiProseReview(
        {
          cycles: [cycle(1)],
          proseVersions: [prose, revision],
          finalCritic: {
            mode: 'DIAGNOSE',
            pass: true,
            severity: 'none',
            issues: [],
          },
          candidateComparisons: [
            {
              fromVersion: 'V0',
              candidateMd: revision,
              decision: 'ACCEPT_REWRITE',
              rationale:
                'Fixes an actual blocking issue without flattening voice.',
              regressions: [],
            },
          ],
        },
        revision,
      ).candidateComparisons,
    ).toHaveLength(1);
    expect(() =>
      validateAiProseReview(
        {
          cycles: [cycle(1)],
          proseVersions: [prose, revision],
          finalCritic: {
            mode: 'DIAGNOSE',
            pass: true,
            severity: 'none',
            issues: [],
          },
          candidateComparisons: [
            {
              fromVersion: 'V0',
              candidateMd: 'another text',
              decision: 'ACCEPT_REWRITE',
              rationale: 'Wrong version',
              regressions: [],
            },
          ],
        },
        revision,
      ),
    ).toThrow(/next actual prose version/);
  });
});
