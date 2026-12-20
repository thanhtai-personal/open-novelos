import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { createHash } from 'node:crypto';

export const MINIMUM_CRITIC_REVISER_CYCLES = 0 as const;

// Unknown client-supplied fields only count when they are actually strings;
// never stringify an object into a value that could pass a shape check.
const stringField = (value: unknown): string =>
  typeof value === 'string' ? value : '';

const TRADEOFF_SEVERITIES = new Set([
  'none',
  'low',
  'minor',
  'medium',
  'major',
  'high',
]);
const CRAFT_ISSUE_KINDS = new Set(['ARTISTIC', 'PREFERENCE']);

type Tradeoff = {
  finding: string;
  excerpt: string;
  rationale: string;
  cost: string;
};

function validateTradeoffs(
  provided: unknown,
  finalIssues: string[],
  severity: string,
  issueKinds: Record<string, unknown>,
  prose: string | undefined,
): Tradeoff[] {
  if (provided === undefined) return [];
  if (!Array.isArray(provided) || provided.length > 20) {
    throw storyError(
      'VALIDATION_ERROR',
      'acceptedTradeoffs must be an array with at most 20 decisions',
    );
  }
  if (!TRADEOFF_SEVERITIES.has(severity) && provided.length > 0) {
    throw storyError(
      'VALIDATION_ERROR',
      'Critical integrity defects cannot be accepted as artistic tradeoffs',
    );
  }
  const seen = new Set<string>();
  return provided.map((candidate) => {
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'acceptedTradeoffs entries must be objects',
      );
    }
    const row = candidate as Record<string, unknown>;
    const strings = ['finding', 'excerpt', 'rationale', 'cost'] as const;
    if (
      strings.some((key) => typeof row[key] !== 'string' || !row[key].trim())
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'A tradeoff requires finding, excerpt, rationale and cost',
      );
    }
    const tradeoff = Object.fromEntries(
      strings.map((key) => [key, (row[key] as string).trim()]),
    ) as Tradeoff;
    const kind = issueKinds[tradeoff.finding];
    if (
      kind === 'INTEGRITY' ||
      (['major', 'high'].includes(severity) &&
        !CRAFT_ISSUE_KINDS.has(String(kind)))
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Major artistic tradeoffs need an explicit non-integrity finding classification',
      );
    }
    if (!finalIssues.includes(tradeoff.finding) || seen.has(tradeoff.finding)) {
      throw storyError(
        'VALIDATION_ERROR',
        'Each tradeoff must match exactly one unresolved finalCritic issue',
      );
    }
    if (prose !== undefined && !prose.includes(tradeoff.excerpt)) {
      throw storyError(
        'VALIDATION_ERROR',
        'Tradeoff evidence must quote the submitted final prose',
      );
    }
    seen.add(tradeoff.finding);
    return tradeoff;
  });
}

function validateWritingEvaluation(value: unknown, prose: string | undefined) {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw storyError(
      'VALIDATION_ERROR',
      'writingEvaluation must be a structured assessment',
    );
  }
  const assessment = value as Record<string, unknown>;
  if (
    !Array.isArray(assessment.dimensions) ||
    assessment.dimensions.length < 1 ||
    assessment.dimensions.length > 12
  ) {
    throw storyError(
      'VALIDATION_ERROR',
      'writingEvaluation requires 1-12 independently considered dimensions',
    );
  }
  const names = new Set<string>();
  const dimensions = assessment.dimensions.map((candidate: unknown) => {
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Each Writing Eval dimension must be an object',
      );
    }
    const row = candidate as Record<string, unknown>;
    const facet = typeof row.facet === 'string' ? row.facet.trim() : '';
    const result = row.assessment;
    const observation =
      typeof row.observation === 'string' ? row.observation.trim() : '';
    const excerpt = typeof row.excerpt === 'string' ? row.excerpt.trim() : '';
    if (
      !facet ||
      names.has(facet) ||
      !observation ||
      !['STRENGTH', 'TRADEOFF', 'NEEDS_REVIEW', 'UNKNOWN'].includes(
        String(result),
      ) ||
      (result !== 'UNKNOWN' && !excerpt) ||
      (excerpt && prose !== undefined && !prose.includes(excerpt))
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Writing Eval dimensions need distinct facets, observations and authentic prose evidence',
      );
    }
    names.add(facet);
    return {
      facet,
      assessment: result,
      observation,
      ...(excerpt ? { excerpt } : {}),
    };
  });
  return {
    dimensions,
    // A client-produced evaluation is NEVER proof of independent server review.
    evidenceAuthority: 'CLIENT_SELF_REPORTED',
  };
}

function validateCandidateComparisons(
  value: unknown,
  versions: unknown,
): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 12 || !Array.isArray(versions)) {
    throw storyError(
      'VALIDATION_ERROR',
      'candidateComparisons needs proseVersions and at most 12 comparisons',
    );
  }
  return value.map((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw storyError(
        'VALIDATION_ERROR',
        'Candidate comparison must be an object',
      );
    }
    const row = raw as Record<string, unknown>;
    const match = /^V(\d+)$/u.exec(stringField(row.fromVersion));
    const sourceIndex = match ? Number(match[1]) : -1;
    const decision = row.decision;
    const candidate = row.candidateMd;
    if (
      !Number.isInteger(sourceIndex) ||
      sourceIndex < 0 ||
      sourceIndex >= versions.length ||
      !['KEEP_ORIGINAL', 'ACCEPT_REWRITE'].includes(String(decision)) ||
      typeof candidate !== 'string' ||
      !candidate.trim() ||
      candidate === versions[sourceIndex] ||
      typeof row.rationale !== 'string' ||
      !row.rationale.trim() ||
      !Array.isArray(row.regressions) ||
      row.regressions.some((item) => typeof item !== 'string')
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Candidate comparison requires a distinct candidate, source version, decision, rationale and regressions',
      );
    }
    if (
      decision === 'ACCEPT_REWRITE' &&
      versions[sourceIndex + 1] !== candidate
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Accepted candidate must equal the next actual prose version',
      );
    }
    if (
      decision === 'KEEP_ORIGINAL' &&
      versions[sourceIndex + 1] === candidate
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Rejected candidate must not be recorded as an accepted rewrite',
      );
    }
    return row;
  });
}

export function validateAiProseReview(
  value: Record<string, unknown> | undefined,
  finalProseMd?: string,
) {
  if (!value) {
    throw storyError(
      'VALIDATION_ERROR',
      'AI prose requires Critic diagnosis evidence, not a fixed number of rewrites',
    );
  }
  const cycles = Array.isArray(value.cycles) ? value.cycles : [];
  const finalCritic = value.finalCritic;
  if (finalCritic !== undefined) {
    if (
      !finalCritic ||
      typeof finalCritic !== 'object' ||
      Array.isArray(finalCritic)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'finalCritic must be a DIAGNOSE object',
      );
    }
    const diagnosis = finalCritic as Record<string, unknown>;
    if (
      diagnosis.mode !== 'DIAGNOSE' ||
      typeof diagnosis.pass !== 'boolean' ||
      !Array.isArray(diagnosis.issues) ||
      diagnosis.issues.some((issue) => typeof issue !== 'string')
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'finalCritic requires DIAGNOSE, pass and issues',
      );
    }
  } else if (cycles.length < 3) {
    // Preserve genuine legacy three-cycle review payloads.
    throw storyError(
      'VALIDATION_ERROR',
      'Zero to two rewrites require finalCritic evidence',
    );
  }

  let expectedInput = 'V0';
  for (let index = 0; index < cycles.length; index += 1) {
    const raw = cycles[index];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw storyError(
        'VALIDATION_ERROR',
        `proseReview cycle ${index + 1} is invalid`,
      );
    }
    const cycle = raw as Record<string, unknown>;
    const expectedOutput = `V${index + 1}`;
    if (cycle.criticMode !== 'DIAGNOSE' || cycle.reviserMode !== 'REWRITE') {
      throw storyError(
        'VALIDATION_ERROR',
        `proseReview cycle ${index + 1} must use DIAGNOSE → REWRITE`,
      );
    }
    if (
      cycle.inputVersion !== expectedInput ||
      cycle.outputVersion !== expectedOutput
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        `proseReview cycle ${index + 1} must review ${expectedInput} and rewrite to ${expectedOutput}`,
      );
    }
    if (cycle.rewriteApplied !== true) {
      throw storyError(
        'VALIDATION_ERROR',
        `proseReview cycle ${index + 1} must record an actual rewrite`,
      );
    }
    if (
      typeof cycle.diagnosisSummary !== 'string' ||
      !cycle.diagnosisSummary.trim()
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        `proseReview cycle ${index + 1} requires a diagnosis summary`,
      );
    }
    expectedInput = expectedOutput;
  }

  const proseVersions = value.proseVersions;
  if (finalProseMd !== undefined) {
    if (
      !Array.isArray(proseVersions) ||
      proseVersions.length !== cycles.length + 1 ||
      proseVersions.some((prose) => typeof prose !== 'string' || !prose.trim())
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'proseReview requires actual proseVersions V0 through the final rewrite',
      );
    }
    for (let index = 1; index < proseVersions.length; index += 1) {
      if (proseVersions[index] === proseVersions[index - 1]) {
        throw storyError(
          'VALIDATION_ERROR',
          `proseReview V${index} must change the prose from V${index - 1}`,
        );
      }
    }
    if (proseVersions[proseVersions.length - 1] !== finalProseMd) {
      throw storyError(
        'VALIDATION_ERROR',
        'proseReview final prose version must match submitted contentMd',
      );
    }
  }

  // Optional last-craft provenance supplied by connected clients. Validate
  // evidence against the ACTUAL submitted prose; never trust a bare claim.
  let vietnameseFinalEvidence: Record<string, unknown> | null = null;
  if (value.vietnameseFinal !== undefined) {
    const evidence = value.vietnameseFinal;
    if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) {
      throw storyError(
        'VALIDATION_ERROR',
        'Vietnamese Final evidence must be an object',
      );
    }
    const row = evidence as Record<string, unknown>;
    const hash = (prose: string) =>
      createHash('sha256').update(prose).digest('hex');
    const digest = /^[a-f0-9]{64}$/iu;
    const stage = row.stage;
    const unchanged = row.no_material_change;
    if (
      !['VIETNAMESE_FINAL', 'SKIPPED'].includes(String(stage)) ||
      (stage === 'VIETNAMESE_FINAL' && row.mode !== 'POLISH') ||
      (stage === 'SKIPPED' && row.mode !== 'SKIP') ||
      !digest.test(stringField(row.inputHash)) ||
      !digest.test(stringField(row.outputHash)) ||
      typeof unchanged !== 'boolean' ||
      (unchanged && row.inputHash !== row.outputHash) ||
      (!unchanged && row.inputHash === row.outputHash) ||
      (stage === 'SKIPPED' && !unchanged)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Vietnamese Final evidence is malformed or contradictory',
      );
    }
    if (finalProseMd !== undefined && row.outputHash !== hash(finalProseMd)) {
      throw storyError(
        'VALIDATION_ERROR',
        'Vietnamese Final output hash must match the submitted final prose',
      );
    }
    // This checks provenance, NOT complete equivalence of story semantics.
    vietnameseFinalEvidence = row;
  }

  const criticalIssues = Array.isArray(value.criticalIssuesRemaining)
    ? value.criticalIssuesRemaining.map(String).filter(Boolean)
    : [];
  const publicationReady = value.publicationReady === true;
  const diagnosis =
    finalCritic &&
    typeof finalCritic === 'object' &&
    !Array.isArray(finalCritic)
      ? (finalCritic as Record<string, unknown>)
      : null;
  const finalIssues = diagnosis
    ? (diagnosis.issues as string[]).map(String).filter(Boolean)
    : [];
  const severity = (
    typeof diagnosis?.severity === 'string'
      ? diagnosis.severity
      : diagnosis?.severity == null
        ? 'none'
        : 'invalid'
  ).toLowerCase();
  const issueKinds =
    diagnosis?.issueKinds &&
    typeof diagnosis.issueKinds === 'object' &&
    !Array.isArray(diagnosis.issueKinds)
      ? (diagnosis.issueKinds as Record<string, unknown>)
      : {};
  if (
    diagnosis?.issueKinds !== undefined &&
    (!diagnosis.issueKinds ||
      typeof diagnosis.issueKinds !== 'object' ||
      Array.isArray(diagnosis.issueKinds) ||
      Object.entries(issueKinds).some(
        ([issue, kind]) =>
          !finalIssues.includes(issue) ||
          !['INTEGRITY', 'CRAFT', 'ARTISTIC', 'PREFERENCE'].includes(
            String(kind),
          ),
      ))
  ) {
    throw storyError(
      'VALIDATION_ERROR',
      'Critic issueKinds must classify only actual final issues',
    );
  }
  const acceptedTradeoffs = validateTradeoffs(
    value.acceptedTradeoffs,
    finalIssues,
    severity,
    issueKinds,
    finalProseMd,
  );
  const candidateComparisons = validateCandidateComparisons(
    value.candidateComparisons,
    proseVersions,
  );
  const writingEvaluation = validateWritingEvaluation(
    value.writingEvaluation,
    finalProseMd,
  );
  // Metadata from external GPT clients is validated for shape and source
  // correspondence; it is NOT proof that an independent model ran the review.
  if (acceptedTradeoffs.length && diagnosis?.pass !== false) {
    throw storyError(
      'VALIDATION_ERROR',
      'Retained creative findings must remain visible as finalCritic.pass=false',
    );
  }
  const unresolvedIssues = finalIssues.filter(
    (issue) =>
      !acceptedTradeoffs.some((tradeoff) => tradeoff.finding === issue),
  );
  const hardBlocked =
    criticalIssues.length > 0 ||
    (severity === 'critical' && finalIssues.length > 0) ||
    finalIssues.some((issue) => issueKinds[issue] === 'INTEGRITY');
  const qualityDisposition = hardBlocked
    ? 'INTEGRITY_BLOCKED'
    : unresolvedIssues.length > 0 ||
        (diagnosis?.pass === false && !finalIssues.length)
      ? 'NEEDS_REVIEW'
      : acceptedTradeoffs.length > 0
        ? 'READY_WITH_TRADEOFFS'
        : diagnosis?.pass === true || !diagnosis
          ? 'READY'
          : 'NEEDS_REVIEW';
  if (
    value.qualityDisposition !== undefined &&
    value.qualityDisposition !== qualityDisposition
  ) {
    throw storyError(
      'VALIDATION_ERROR',
      'qualityDisposition must match the actual critic findings and tradeoffs',
    );
  }
  if (
    publicationReady &&
    !['READY', 'READY_WITH_TRADEOFFS'].includes(qualityDisposition)
  ) {
    throw storyError(
      'VALIDATION_ERROR',
      'Publication candidate is blocked while material prose issues remain',
      { criticalIssues, unresolvedIssues },
    );
  }

  return {
    minimumCycles: MINIMUM_CRITIC_REVISER_CYCLES,
    cycles,
    ...(finalCritic !== undefined ? { finalCritic } : {}),
    ...(vietnameseFinalEvidence
      ? { vietnameseFinal: vietnameseFinalEvidence }
      : {}),
    ...(Array.isArray(proseVersions) ? { proseVersions } : {}),
    ...(value.acceptedTradeoffs !== undefined ? { acceptedTradeoffs } : {}),
    ...(value.candidateComparisons !== undefined
      ? { candidateComparisons }
      : {}),
    ...(writingEvaluation ? { writingEvaluation } : {}),
    qualityDisposition,
    criticalIssuesRemaining: criticalIssues,
    publicationReady:
      publicationReady &&
      ['READY', 'READY_WITH_TRADEOFFS'].includes(qualityDisposition),
  };
}
