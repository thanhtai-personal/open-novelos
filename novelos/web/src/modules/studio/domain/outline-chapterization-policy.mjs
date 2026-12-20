import { isRetiredOutlineNode } from "./outline-node-lifecycle.mjs";

const REQUIRED_FIELDS = [
  'arcRole', 'startState', 'nearDesire', 'stakes', 'opposition', 'actionChain', 'resistance',
  'turningPoint', 'climax', 'endState', 'relationshipMovement', 'capabilityMovement', 'worldMovement',
  'readerFeeling', 'mustDescribe', 'describeLightly', 'povKnowledge', 'authorSecret', 'continuityIn',
  'continuityOut', 'bugAudit', 'canonAudit', 'flowAudit', 'reviewState', 'openDecisions',
];

function text(value) {
  return String(value ?? '').normalize('NFC').trim();
}

function orderedOutlineNodes(graph) {
  const outlines = (graph?.nodes ?? []).filter((node) => node?.kind === 'outline');
  const byId = new Map(outlines.map((node) => [String(node.id), node]));
  const orderedIds = [...new Set((graph?.linkedLists?.outline ?? []).flatMap((list) => list?.nodeIds ?? []).map(String))];
  return [
    ...orderedIds.map((id) => byId.get(id)).filter(Boolean),
    ...outlines.filter((node) => !orderedIds.includes(String(node.id))),
  ];
}

export function planOutlineChapterization(graph) {
  const criticalNodeIds = new Set((graph?.issues ?? [])
    .filter((issue) => issue?.severity === 'critical' && issue?.nodeId)
    .map((issue) => String(issue.nodeId)));
  const eligibleNodeIds = [];
  const alreadyReadyNodeIds = [];
  const unreviewedReadyNodeIds = [];
  const reviewedReadyNodeIds = [];
  const warnings = [];

  for (const node of orderedOutlineNodes(graph)) {
    if (isRetiredOutlineNode(node)) continue;
    const id = String(node.id);
    const data = node?.data && typeof node.data === 'object' && !Array.isArray(node.data) ? node.data : {};
    if (data.readyForChapterization === true && /^READY(?:\b|_)/i.test(text(data.chapterizationGate))) {
      alreadyReadyNodeIds.push(id);
      const explicitlyReviewed = /^APPROVED$/i.test(text(node.status || data.status));
      (explicitlyReviewed ? reviewedReadyNodeIds : unreviewedReadyNodeIds).push(id);
      continue;
    }

    const reasons = [];
    const status = text(node.status || data.status);
    const gate = text(data.chapterizationGate);
    if (/DEFERRED_CANON|DEFERRED|CANON_PENDING/i.test(`${status} ${gate}`)) reasons.push('deferred-canon');
    if (status !== 'DRAFT_REVIEW') reasons.push('status-not-draft-review');
    if (!/^CLEAN(?:_|\b)/i.test(text(data.reviewState))) reasons.push('review-not-clean');
    for (const field of REQUIRED_FIELDS) if (!text(data[field])) reasons.push(`missing-${field}`);
    if (!/PASS/i.test(text(data.bugAudit))) reasons.push('bug-audit-not-pass');
    if (!/PASS/i.test(text(data.canonAudit))) reasons.push('canon-audit-not-pass');
    if (!/PASS/i.test(text(data.flowAudit))) reasons.push('flow-audit-not-pass');
    if (criticalNodeIds.has(id)) reasons.push('critical-graph-issue');

    eligibleNodeIds.push(id);
    if (reasons.length) warnings.push({ id, reasons: [...new Set(reasons)] });
  }

  return {
    eligibleNodeIds,
    alreadyReadyNodeIds,
    unreviewedReadyNodeIds,
    reviewedReadyNodeIds,
    warningNodeIds: warnings.map((row) => row.id),
    warnings,
    // Compatibility fields: workflow diagnostics are no longer blockers.
    blockedNodeIds: [],
    blocked: [],
  };
}

function readyOutlineNodeInput(node, reviewed) {
  const data = node?.data && typeof node.data === 'object' && !Array.isArray(node.data) ? node.data : {};
  const approved = reviewed || /^APPROVED$/i.test(text(node?.status || data.status));
  return {
    id: text(node?.id),
    kind: 'outline',
    subtype: text(node?.subtype || 'arc'),
    label: text(node?.label),
    status: approved ? 'APPROVED' : 'READY',
    data: {
      ...data,
      status: approved ? 'APPROVED' : 'READY',
      chapterizationGate: approved
        ? 'READY_FOR_CHAPTERIZATION — readiness signal; tác giả đã review trong NovelOS Studio.'
        : 'READY_FOR_CHAPTERIZATION — readiness signal; chưa được tác giả review, chỉ cảnh báo.',
      readyForChapterization: true,
      authorReviewed: approved,
      authorReviewState: approved ? 'CONFIRMED' : 'PENDING',
    },
  };
}

export function automatedOutlineNodeInput(node) {
  return readyOutlineNodeInput(node, false);
}

export function reviewedOutlineNodeInput(node) {
  return readyOutlineNodeInput(node, true);
}
