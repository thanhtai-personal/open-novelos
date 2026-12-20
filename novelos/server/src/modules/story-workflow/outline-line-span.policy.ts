/**
 * Causal-scope check for ARC_OUTLINE. This is not a chapter quota.
 *
 * Fail-closed on evidence, not on count: every ARC_OUTLINE node at
 * resolutionLevel 2+ must show it organizes a multi-chapter arc, either with
 * at least two distinct line developments or with an explicit short-milestone
 * declaration (a cold open) carrying a reason. A node with no evidence at all
 * is the scope mismatch the advisory checks cannot see: silence is not scope.
 * Two developments is the definitional minimum for "multiple chapters", not a
 * target count; do not invent filler developments to reach it — merge a node
 * that cannot show two genuinely distinct causal movements into its parent.
 * L1 stays exempt: the broadest direction must not pre-decide chapter numbers.
 *
 * A line development is one braided story line's movement inside the node,
 * stated as a single sentence following the arc's causal structure: a want
 * meets resistance, a choice is made, somebody pays, and something carries
 * over. It is deliberately NOT a chapter premise: listing the chapters a node
 * could contain turns L2 into a chapter list. Evidence lives in the
 * `lineSpanEvidence` sidecar (contentJson), never as a field on the unit.
 *
 * LEGACY FALLBACK: rows may still carry the pre-rename key
 * `chapterSpanEvidence` / `distinctChapterPremises` (e.g. L2 proposals
 * submitted before this rename, and the existing service tests). The policy
 * reads the legacy key only when `lineSpanEvidence` is absent; it is never
 * required, never written by new proposals, and the skill forbids chapter
 * premises as grain evidence. The fallback exists because
 * story-proposals.service.ts (103 KB) is above the gateway's ~100 KB push
 * limit, so its import still points at the legacy alias file for now; a
 * follow-up commit can finish the rename there and drop this fallback.
 */
export const MIN_DISTINCT_LINE_DEVELOPMENTS = 2;

type ScopeEvidence = {
  stableId?: unknown;
  distinctLineDevelopments?: unknown;
  /** Legacy alias, read only when distinctLineDevelopments is absent. */
  distinctChapterPremises?: unknown;
  scopeAssessment?: unknown;
  scopeRisk?: unknown;
  shortMilestoneReason?: unknown;
};

export type OutlineLineSpanEvidenceRow = ScopeEvidence;

export type OutlineLineSpanIssue = {
  code: 'OUTLINE_SCOPE_THIN' | 'OUTLINE_NODE_LINE_SPAN_INSUFFICIENT';
  message: string;
  details: { stableId: string; evidence: string[]; requiredNextAction: string };
};

const normalizeDevelopment = (value: string) =>
  value
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('vi-VN')
    .replace(/\s+/gu, ' ');

/**
 * An intentional short milestone (for example a one-chapter cold open) is
 * valid only when the AI says so explicitly and says why. The declaration
 * may live on the unit or on its evidence row.
 */
const isShortMilestone = (
  unit: Record<string, unknown>,
  row: ScopeEvidence | null,
): boolean => {
  const declared =
    unit.scopeAssessment === 'SHORT_MILESTONE' ||
    row?.scopeAssessment === 'SHORT_MILESTONE';
  if (!declared) return false;
  const reason = unit.shortMilestoneReason ?? row?.shortMilestoneReason;
  return typeof reason === 'string' && reason.trim().length > 0;
};

/**
 * A short cold open is valid when explicitly declared as one. Warn when there
 * is concrete evidence of repetition, explicitly missing causal change, or an
 * author/AI THIN assessment — or, at resolutionLevel 2+, when a node shows no
 * evidence that it spans more than one chapter.
 */
export function validateOutlineLineSpan(
  documentType: string,
  outlineUnits: ReadonlyArray<Record<string, unknown>>,
  contentJson: Record<string, unknown> | undefined | null,
  resolutionLevel?: number,
): OutlineLineSpanIssue | null {
  if (documentType !== 'ARC_OUTLINE') return null;
  // The level comes from the caller when given; otherwise read it from the
  // proposal's own contentJson, which carries the resolutionLevel the AI
  // declared. L1 (and an undeclared level) stays advisory-only.
  const declaredLevel =
    typeof resolutionLevel === 'number'
      ? resolutionLevel
      : contentJson?.resolutionLevel;
  const requireEvidence =
    typeof declaredLevel === 'number' && declaredLevel >= 2;
  const rawEvidence =
    contentJson?.lineSpanEvidence ?? contentJson?.chapterSpanEvidence;
  const rows: ScopeEvidence[] = Array.isArray(rawEvidence)
    ? rawEvidence.filter((item): item is ScopeEvidence =>
        Boolean(item && typeof item === 'object' && !Array.isArray(item)),
      )
    : [];

  for (const unit of outlineUnits) {
    const stableId = typeof unit.stableId === 'string' ? unit.stableId : '';
    if (!stableId) continue;
    const matches = rows.filter((item) => item.stableId === stableId);
    const row = matches.length === 1 ? matches[0] : null;
    const developments = Array.isArray(row?.distinctLineDevelopments)
      ? row.distinctLineDevelopments.filter(
          (item): item is string =>
            typeof item === 'string' && item.trim().length > 0,
        )
      : Array.isArray(row?.distinctChapterPremises)
        ? row.distinctChapterPremises.filter(
            (item): item is string =>
              typeof item === 'string' && item.trim().length > 0,
          )
        : [];
    const distinctCount = new Set(developments.map(normalizeDevelopment)).size;
    // Fail-closed scope gate (L2+): a node that cannot show two distinct
    // line developments, and is not an explicitly declared short milestone,
    // is a chapter-sized node at arc level — the scope mismatch.
    if (
      requireEvidence &&
      !isShortMilestone(unit, row) &&
      distinctCount < MIN_DISTINCT_LINE_DEVELOPMENTS
    ) {
      return {
        code: 'OUTLINE_NODE_LINE_SPAN_INSUFFICIENT',
        message:
          'Each ARC_OUTLINE node at this level must credibly span more than one chapter. Do not split one scene or chapter into extra semantic levels.',
        details: {
          stableId,
          evidence: [
            matches.length === 0
              ? 'no lineSpanEvidence row for this node'
              : `only ${distinctCount} distinct line development(s) in evidence`,
          ],
          requiredNextAction:
            'Supply at least two genuinely distinct line developments in lineSpanEvidence (sidecar, not graph node), merge the too-small node into its broader parent, or declare it an intentional short milestone with a shortMilestoneReason. Do not invent filler developments to reach the minimum.',
        },
      };
    }
    const repeated =
      developments.length >= 2 && distinctCount < developments.length / 2;
    const thin =
      row?.scopeAssessment === 'THIN' ||
      row?.scopeRisk === 'THIN' ||
      unit.scopeAssessment === 'THIN';
    const causalKeys = ['causalMovement', 'stateChange', 'consequence'];
    const declared = causalKeys.filter((key) =>
      Object.prototype.hasOwnProperty.call(unit, key),
    );
    const emptyCausality =
      declared.length >= 2 &&
      declared.every(
        (key) => typeof unit[key] !== 'string' || !String(unit[key]).trim(),
      );
    if (!repeated && !thin && !emptyCausality) continue;
    const evidence = [
      ...(repeated
        ? ['repeated developments without new causal movement']
        : []),
      ...(thin ? ['source explicitly assessed scope as THIN'] : []),
      ...(emptyCausality
        ? ['declared causal/state-change fields are empty']
        : []),
    ];
    return {
      code: 'OUTLINE_SCOPE_THIN',
      message:
        'This milestone may lack distinct causal movement; chapter count is not a validity criterion.',
      details: {
        stableId,
        evidence,
        requiredNextAction:
          'Review objective, conflict and state change. Keep intentional short milestones, or revise/merge genuinely thin ones. Do not add filler chapters or extra levels to reach a number.',
      },
    };
  }
  return null;
}
