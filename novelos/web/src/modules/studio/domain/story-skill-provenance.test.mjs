import assert from 'node:assert/strict';
import test from 'node:test';
import { currentNodeSkillCount, currentNodeSkillProvenance } from './story-skill-provenance.mjs';

test('current outline node shows distinct skills only from its own content version', () => {
  const node = { provenance: { versionId: 'version-2' }, data: { skillProvenance: [
    { skillId: 'a', skillName: 'A', skillVersion: 2, usageStage: 'GENERATION', usageStatus: 'LOADED', contentVersionId: 'version-2' },
    { skillId: 'a', skillName: 'A', skillVersion: 2, usageStage: 'GENERATION', usageStatus: 'APPLIED_REPORTED', contentVersionId: 'version-2' },
    { skillId: 'b', skillName: 'B', skillVersion: 1, usageStage: 'VALIDATION', usageStatus: 'EXECUTED', contentVersionId: 'version-2' },
    { skillId: 'old', skillName: 'Old', skillVersion: 1, usageStage: 'GENERATION', usageStatus: 'LOADED', contentVersionId: 'version-1' },
  ] } };
  assert.equal(currentNodeSkillCount(node), 2);
  assert.equal(currentNodeSkillProvenance(node).length, 3);
});

test('legacy and manually created nodes have no verified skill records', () => {
  assert.deepEqual(currentNodeSkillProvenance({ data: {} }), []);
  assert.equal(currentNodeSkillCount({ provenance: {}, data: { skillProvenance: [] } }), 0);
});

test('approved revision uses its immutable proposal version, not the mutable working id', () => {
  const node = { provenance: { versionId: 'working-version', contentVersionId: 'proposal-2' }, data: { skillProvenance: [
    { skillId: 'current', skillName: 'Current', skillVersion: 2, usageStage: 'REVISION', usageStatus: 'APPLIED_REPORTED', contentVersionId: 'proposal-2' },
    { skillId: 'old', skillName: 'Old', skillVersion: 1, usageStage: 'GENERATION', usageStatus: 'LOADED', contentVersionId: 'proposal-1' },
  ] } };
  assert.deepEqual(currentNodeSkillProvenance(node).map((row) => row.skillId), ['current']);
});
