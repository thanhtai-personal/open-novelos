import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createLivingOutlineSession,
  selectLivingOutlineCandidateRecord,
} from '../../engine/lib/living-outline-runtime.mjs';

function candidate(id, causalGeometry, independentInitiative = false) {
  return {
    id,
    title: `Tương lai ${id}`,
    causalGeometry,
    story: `Một diễn biến nhân quả riêng cho ${id}.`,
    vectorIds: ['VECTOR-1'],
    independentInitiative,
    decisiveChoice: `Lựa chọn ${id}`,
    price: `Cái giá ${id}`,
    carryover: `Đà nối ${id}`,
    readerPull: `Câu hỏi ${id}`,
    residue: `Dư âm ${id}`,
    progressionPath: `Tiến triển ${id}`,
    canonSafety: 'Không vượt owner lock.',
    structuralDifference: `Cấu trúc ${causalGeometry}`,
    evaluation: {
      characterTruth: 4,
      agency: 4,
      worldAutonomy: independentInitiative ? 5 : 3,
      causalDensity: 4,
      readerPull: 4,
      surpriseInevitability: 4,
      progressionIntegrity: 4,
      longTermGenerativity: 4,
      residueQuality: 4,
      canonSafety: 5,
    },
  };
}

const generation = {
  currentCausalState: 'Nhân vật và thế giới đều đang chịu lực ép có nguyên nhân.',
  ownerLocks: ['Không vượt knowledge boundary.'],
  targetHorizon: 'Arc kế tiếp',
  spoilerBoundary: 'Không lộ bí mật của phe đối địch.',
  liveVectors: [
    {
      id: 'VECTOR-1',
      label: 'Sức ép thể chế',
      actor: 'Một cơ cấu quyền lực',
      desire: 'Giữ quyền kiểm soát',
      pressure: 'Nguồn lực suy giảm',
      capability: 'Có quyền điều phối',
      unresolvedConsequence: 'Một quyết định cũ chưa trả giá',
      independentAction: 'Tự hành động dù nhân vật chính đứng ngoài',
    },
    {
      id: 'VECTOR-2',
      label: 'Mục tiêu trước mắt',
      actor: 'Nhân vật trung tâm',
      desire: 'Giải quyết nguy cơ hiện tại',
      pressure: 'Thời gian cạn dần',
      capability: 'Có thể điều tra',
      unresolvedConsequence: 'Một cam kết cũ chưa hoàn thành',
      independentAction: 'Tiếp tục điều tra nếu phe đối địch chưa xuất hiện',
    },
  ],
  candidates: [
    candidate('FUTURE-A', 'protagonist-seizes-opportunity'),
    candidate('FUTURE-B', 'another-actor-seizes-initiative', true),
    candidate('FUTURE-C', 'old-consequence-collides'),
  ],
  recommendedCandidateId: 'FUTURE-B',
  selectionReason: 'Route này giữ thế giới tự vận động và tạo residue tốt.',
  intentionalResidues: ['Một món nợ vẫn còn sống.'],
};

test('creates a non-canon living-outline session with structurally different futures', () => {
  const session = createLivingOutlineSession({
    sessionId: 'living-outline-1',
    anchorNodeId: 'OUTLINE-ARC-1',
    anchorNextNodeId: null,
    parentNodeId: 'OUTLINE-PHASE-1',
    knowledgeVersion: 'knowledge-1',
    graphGeneratedAt: '2026-09-13T00:00:00.000Z',
    sourceTaskId: 'task-1',
    instruction: 'Mở arc mới',
    generation,
    createdAt: '2026-09-13T00:00:00.000Z',
  });

  assert.equal(session.status, 'CANDIDATES_READY');
  assert.equal(session.canonStatus, 'NON_CANON');
  assert.equal(session.candidates.length, 3);
  assert.equal(session.selectedCandidateId, null);
});

test('rejects cosmetic variants that reuse the same causal geometry', () => {
  assert.throws(() => createLivingOutlineSession({
    sessionId: 'living-outline-2',
    anchorNodeId: 'OUTLINE-ARC-1',
    knowledgeVersion: 'knowledge-1',
    graphGeneratedAt: '2026-09-13T00:00:00.000Z',
    generation: {
      ...generation,
      candidates: [
        candidate('FUTURE-A', 'same-loop'),
        candidate('FUTURE-B', 'same-loop', true),
        candidate('FUTURE-C', 'same-loop'),
      ],
    },
  }), /causal geometry/i);
});

test('selecting a future records author intent without canonizing it', () => {
  const session = createLivingOutlineSession({
    sessionId: 'living-outline-3',
    anchorNodeId: 'OUTLINE-ARC-1',
    knowledgeVersion: 'knowledge-1',
    graphGeneratedAt: '2026-09-13T00:00:00.000Z',
    generation,
  });
  const selected = selectLivingOutlineCandidateRecord(session, 'FUTURE-C', '2026-09-13T01:00:00.000Z');

  assert.equal(selected.status, 'ROUTE_SELECTED');
  assert.equal(selected.canonStatus, 'NON_CANON');
  assert.equal(selected.selectedCandidateId, 'FUTURE-C');
  assert.equal(selected.selectedAt, '2026-09-13T01:00:00.000Z');
});
