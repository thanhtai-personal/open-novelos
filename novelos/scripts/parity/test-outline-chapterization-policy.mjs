import assert from 'node:assert/strict';
import test from 'node:test';
import {
  automatedOutlineNodeInput,
  planOutlineChapterization,
  reviewedOutlineNodeInput,
} from '../../web/src/modules/studio/domain/outline-chapterization-policy.mjs';

const completeData = {
  arcRole: 'Vai trò', startState: 'Đầu', nearDesire: 'Muốn', stakes: 'Giá', opposition: 'Đối kháng',
  actionChain: 'A → B', resistance: 'Cản', turningPoint: 'Đổi', climax: 'Cao trào', endState: 'Cuối',
  relationshipMovement: 'Quan hệ', capabilityMovement: 'Năng lực', worldMovement: 'Thế giới',
  readerFeeling: 'Cảm giác', mustDescribe: 'Phải tả', describeLightly: 'Tả nhẹ', povKnowledge: 'POV',
  authorSecret: 'Bí mật', continuityIn: 'Vào', continuityOut: 'Ra', bugAudit: 'ROUND-REVIEW PASS',
  canonAudit: 'PASS', flowAudit: 'PASS', reviewState: 'CLEAN_ROUND_4', openDecisions: 'Tên địa điểm còn mở',
  chapterizationGate: 'BLOCKED — dàn ý arc đang chờ duyệt; chưa sinh chapter card.',
  readyForChapterization: false,
  canonRefs: ['canon/a.md'],
};

function outline(id, status, data = {}) {
  return { id, kind: 'outline', subtype: 'arc', label: id, status, data: { ...completeData, ...data } };
}

test('mọi arc có thể chapterize; readiness gaps chỉ tạo warning', () => {
  const graph = {
    nodes: [
      outline('P1-A', 'DRAFT_REVIEW'),
      outline('P1-B', 'DRAFT_REVIEW', { climax: '' }),
      outline('P1-L', 'DEFERRED_CANON', { chapterizationGate: 'BLOCKED — DEFERRED_CANON' }),
    ],
    issues: [],
    linkedLists: { outline: [{ nodeIds: ['P1-A', 'P1-B', 'P1-L'] }] },
  };

  const plan = planOutlineChapterization(graph);
  assert.deepEqual(plan.eligibleNodeIds, ['P1-A', 'P1-B', 'P1-L']);
  assert.deepEqual(plan.blockedNodeIds, []);
  assert.deepEqual(plan.warningNodeIds, ['P1-B', 'P1-L']);
  assert.equal(plan.alreadyReadyNodeIds.length, 0);
});

test('critical graph issue cảnh báo nhưng không khóa chapterization', () => {
  const graph = {
    nodes: [outline('P1-A', 'DRAFT_REVIEW')],
    issues: [{ severity: 'critical', nodeId: 'P1-A', code: 'broken-canon-node-link' }],
    linkedLists: { outline: [{ nodeIds: ['P1-A'] }] },
  };
  const plan = planOutlineChapterization(graph);
  assert.deepEqual(plan.eligibleNodeIds, ['P1-A']);
  assert.deepEqual(plan.blockedNodeIds, []);
  assert.deepEqual(plan.warningNodeIds, ['P1-A']);
  assert.match(plan.warnings[0].reasons.join(','), /critical-graph-issue/);
});

test('node đã READY được nhận biết nhưng không duyệt lại', () => {
  const graph = {
    nodes: [outline('P1-A', 'READY', {
      chapterizationGate: 'READY_FOR_CHAPTERIZATION',
      readyForChapterization: true,
      authorReviewed: false,
      authorReviewState: 'PENDING',
    })],
    issues: [],
    linkedLists: { outline: [{ nodeIds: ['P1-A'] }] },
  };
  const plan = planOutlineChapterization(graph);
  assert.deepEqual(plan.eligibleNodeIds, []);
  assert.deepEqual(plan.alreadyReadyNodeIds, ['P1-A']);
  assert.deepEqual(plan.unreviewedReadyNodeIds, ['P1-A']);
  assert.deepEqual(plan.reviewedReadyNodeIds, []);
});

test('readiness marker cho AI vẫn giữ cảnh báo chưa được tác giả review', () => {
  const node = outline('P1-A', 'DRAFT_REVIEW');
  const automated = automatedOutlineNodeInput(node);
  assert.equal(automated.status, 'READY');
  assert.equal(automated.data.status, 'READY');
  assert.match(String(automated.data.chapterizationGate), /^READY_FOR_CHAPTERIZATION/);
  assert.equal(automated.data.readyForChapterization, true);
  assert.equal(automated.data.authorReviewed, false);
  assert.equal(automated.data.authorReviewState, 'PENDING');
  assert.equal(automated.data.actionChain, node.data.actionChain);
  assert.deepEqual(automated.data.canonRefs, ['canon/a.md']);
});

test('xác nhận review được tách khỏi quyền cho AI chạy', () => {
  const node = outline('P1-A', 'READY', {
    chapterizationGate: 'READY_FOR_CHAPTERIZATION — tự động mở cho AI; chưa được tác giả review.',
    readyForChapterization: true,
    authorReviewed: false,
    authorReviewState: 'PENDING',
  });
  const reviewed = reviewedOutlineNodeInput(node);
  assert.equal(reviewed.status, 'APPROVED');
  assert.equal(reviewed.data.status, 'APPROVED');
  assert.equal(reviewed.data.readyForChapterization, true);
  assert.equal(reviewed.data.authorReviewed, true);
  assert.equal(reviewed.data.authorReviewState, 'CONFIRMED');
  assert.match(String(reviewed.data.chapterizationGate), /tác giả đã review/i);
});
