import assert from 'node:assert/strict';
import test from 'node:test';
import { narrativeCursorForScenePlan, sceneCursorEnvelope } from '../../engine/lib/scene-plan-runtime.mjs';

test('narrative cursor stops at first unfinished beat instead of advancing by prose file', () => {
  const plan = {
    chapter: 12,
    scenes: [
      {
        id: 'S01',
        order: 1,
        status: 'writing',
        beats: [
          { id: 'S01-B01', order: 1, status: 'satisfied' },
          { id: 'S01-B02', order: 2, status: 'partial' },
          { id: 'S01-B03', order: 3, status: 'planned' },
        ],
      },
      {
        id: 'S02',
        order: 2,
        status: 'planned',
        beats: [{ id: 'S02-B01', order: 1, status: 'planned' }],
      },
    ],
  };

  assert.deepEqual(narrativeCursorForScenePlan(plan), {
    sceneId: 'S01',
    beatId: 'S01-B02',
    sceneOrder: 1,
    beatOrder: 2,
    completedSceneIds: [],
    completedBeatIds: ['S01-B01'],
  });
  const envelope = sceneCursorEnvelope(plan);
  assert.equal(envelope.currentBeat.id, 'S01-B02');
  assert.equal(envelope.nextBeat.id, 'S01-B03');
});

test('cursor advances to the next scene only when the current scene is complete', () => {
  const plan = {
    chapter: 12,
    scenes: [
      {
        id: 'S01',
        order: 1,
        status: 'written',
        beats: [
          { id: 'S01-B01', order: 1, status: 'satisfied' },
          { id: 'S01-B02', order: 2, status: 'satisfied' },
        ],
      },
      {
        id: 'S02',
        order: 2,
        status: 'planned',
        beats: [{ id: 'S02-B01', order: 1, status: 'planned' }],
      },
    ],
  };

  const cursor = narrativeCursorForScenePlan(plan);
  assert.equal(cursor.sceneId, 'S02');
  assert.equal(cursor.beatId, 'S02-B01');
  assert.deepEqual(cursor.completedSceneIds, ['S01']);
  assert.deepEqual(cursor.completedBeatIds, ['S01-B01', 'S01-B02']);
});
