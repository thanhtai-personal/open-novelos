import test from 'node:test';
import assert from 'node:assert/strict';
import { requireApprovedOutlineNodes } from './ai-approved-outline-gate.mjs';

const outlineGraph = {
  nodes: [
    { id: 'l1-current', status: 'APPROVED' },
    { id: 'l2-pending', status: 'PENDING_REVIEW' },
    { id: 'l2-not-ready', status: 'APPROVED' },
  ],
  readyNodeIds: ['l1-current', 'l2-pending'],
};

test('AI outline gate accepts only selected current approved nodes', () => {
  assert.deepEqual(requireApprovedOutlineNodes({
    operation: 'write chapter',
    outlineGraph,
    outlineNodeIds: ['l1-current'],
  }), ['l1-current']);
});

test('AI outline gate blocks freeform work without an outline node', () => {
  assert.throws(() => requireApprovedOutlineNodes({
    operation: 'write chapter',
    outlineGraph,
    outlineNodeIds: [],
  }), /AI_WORKFLOW_BLOCKED.*current approved outline/iu);
});

test('AI outline gate blocks missing and unapproved nodes', () => {
  assert.throws(() => requireApprovedOutlineNodes({
    operation: 'chapterize',
    outlineGraph,
    outlineNodeIds: ['missing-node'],
  }), /missing-node/iu);
  assert.throws(() => requireApprovedOutlineNodes({
    operation: 'chapterize',
    outlineGraph,
    outlineNodeIds: ['l2-pending'],
  }), /l2-pending/iu);
  assert.throws(() => requireApprovedOutlineNodes({
    operation: 'chapterize',
    outlineGraph,
    outlineNodeIds: ['l2-not-ready'],
  }), /l2-not-ready/iu);
});
