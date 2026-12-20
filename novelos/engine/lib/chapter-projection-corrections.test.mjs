import test from 'node:test';
import assert from 'node:assert/strict';
import { appendAuthorProjectionCorrection, applyAuthorProjectionCorrections, groupAuthorProjectionCorrectionsByChapter } from './chapter-projection-corrections.mjs';

const sourceHash = 'source-hash';
const base = { chapter: 2, characterId: 'profile-a', characterSourcePath: 'characters/a.md', sourceHash };

test('author correction is append-only, versioned and rejects a stale editor', () => {
  const first = appendAuthorProjectionCorrection(null, { ...base, expectedRevision: 0,
    patch: { location: 'mountain', currentActivity: null }, note: 'Confirmed after chapter 2' }, () => '2026-10-12T00:00:00Z');
  const second = appendAuthorProjectionCorrection(first, { ...base, expectedRevision: 1,
    patch: { location: 'river' } }, () => '2026-10-12T01:00:00Z');
  assert.deepEqual(second.revisions.map((row) => row.revision), [1, 2]);
  assert.equal(second.revisions[0].patch.location, 'mountain');
  assert.deepEqual(second.revisions[1].patch, { location: 'river', currentActivity: null });
  assert.equal(second.revisions[1].authorId, 'local-author');
  assert.throws(() => appendAuthorProjectionCorrection(second, { ...base, expectedRevision: 1,
    patch: { location: 'road' } }), /Reload before saving/u);
  assert.throws(() => appendAuthorProjectionCorrection(second, { ...base, expectedRevision: 2,
    patch: { canonStatus: 'approved' } }), /unsupported character state field/u);
});

test('correction applies to a projection and cumulative state without editing the profile', () => {
  const document = appendAuthorProjectionCorrection(null, { ...base, patch: { location: 'mountain', currentActivity: null } });
  const projection = { id: 'chapter-0002::profile-a', characterId: 'profile-a',
    characterSourcePath: 'characters/a.md', name: 'A', canonicalName: 'A',
    stateAfterChapter: { cultivation: 'Foundation', location: 'road', currentActivity: 'traveling' },
    changedFields: ['location'], reviewStatus: 'derived' };
  const result = applyAuthorProjectionCorrections({ chapter: 2, sourceHash, projections: [projection],
    characters: { A: { cultivation: 'Foundation', location: 'road', currentActivity: 'traveling' } },
    projectionStatus: 'current', document });
  assert.deepEqual(result.projections[0].stateAfterChapter, { cultivation: 'Foundation', location: 'mountain' });
  assert.deepEqual(result.characters.A, { cultivation: 'Foundation', location: 'mountain' });
  assert.equal(result.projections[0].reviewStatus, 'author_confirmed');
  assert.equal(result.projections[0].correctionRevision, 1);
  assert.equal(result.projectionStatus, 'current');
});

test('a correction for another manuscript version is held stale and never changes current state', () => {
  const document = appendAuthorProjectionCorrection(null, { ...base, patch: { location: 'mountain' } });
  const projection = { characterId: 'profile-a', characterSourcePath: 'characters/a.md', name: 'A',
    stateAfterChapter: { location: 'road' } };
  const result = applyAuthorProjectionCorrections({ chapter: 2, sourceHash: 'revised-source',
    projections: [projection], characters: { A: { location: 'road' } }, projectionStatus: 'current', document });
  assert.equal(result.projections[0].stateAfterChapter.location, 'road');
  assert.equal(result.projections[0].stale, true);
  assert.equal(result.projectionStatus, 'stale');
  assert.deepEqual(result.unresolvedCorrections, ['A']);
});

test('a synced correction follows the profile source when Cloud assigns a new character ID', () => {
  const document = appendAuthorProjectionCorrection(null, { ...base, patch: { location: 'mountain' } });
  const result = applyAuthorProjectionCorrections({ chapter: 2, sourceHash,
    projections: [{ id: 'cloud-chapter::cloud-profile', characterId: 'cloud-profile',
      characterSourcePath: 'characters/a.md', canonicalName: 'A', stateAfterChapter: { location: 'road' } }],
    characters: { A: { location: 'road' } }, projectionStatus: 'current', document });
  assert.equal(result.projections[0].characterId, 'cloud-profile');
  assert.equal(result.projections[0].stateAfterChapter.location, 'mountain');
  assert.deepEqual(result.unresolvedCorrections, []);
});

test('many correction revisions are indexed once by chapter for timeline replay', () => {
  const grouped = groupAuthorProjectionCorrectionsByChapter({ revisions: [
    { chapter: 1, revision: 1 }, { chapter: 2, revision: 1 }, { chapter: 1, revision: 2 },
  ] });
  assert.deepEqual(grouped.get(1).revisions.map((row) => row.revision), [1, 2]);
  assert.deepEqual(grouped.get(2).revisions.map((row) => row.revision), [1]);
});

test('an author-confirmed projection is stale when its revision source is missing', () => {
  const result = applyAuthorProjectionCorrections({ chapter: 2, sourceHash,
    projections: [{ characterId: 'profile-a', canonicalName: 'A',
      reviewStatus: 'author_confirmed', correctionRevision: 1,
      stateAfterChapter: { location: 'mountain' } }],
    characters: { A: { location: 'mountain' } }, projectionStatus: 'current', document: null });
  assert.equal(result.projectionStatus, 'stale');
  assert.equal(result.projections[0].stale, true);
  assert.deepEqual(result.unresolvedCorrections, ['A']);
});
