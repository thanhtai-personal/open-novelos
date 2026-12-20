import assert from 'node:assert/strict';
import test from 'node:test';
import {
  creativeIdeaScopesForTask,
  ideaScopeAllowedForTask,
  isSceneDescriptionResourcePath,
} from './story-runtime.mjs';

test('routes ideas into world initialization, motif planning, and scene writing scopes', () => {
  assert.deepEqual(creativeIdeaScopesForTask('world_initial'), ['GENERAL', 'WORLD_INITIAL']);
  assert.deepEqual(creativeIdeaScopesForTask('outline_edit'), ['GENERAL', 'MOTIF']);
  assert.deepEqual(creativeIdeaScopesForTask('write_chapter'), ['GENERAL', 'SCENE']);
  assert.equal(ideaScopeAllowedForTask('write_chapter', { creativeScope: 'WORLD_INITIAL', role: 'PROJECT' }), false);
  assert.equal(ideaScopeAllowedForTask('write_chapter', { creativeScope: 'SCENE', role: 'PROJECT' }), true);
  assert.equal(ideaScopeAllowedForTask('write_chapter', { creativeScope: 'GENERAL', role: 'SOURCE_PATTERN' }), false);
});

test('recognizes reusable scene-description packs without classifying every craft document as one', () => {
  assert.equal(isSceneDescriptionResourcePath('@novelos/skills/novel-writing/references/craft/immortal-sect-scenery.md'), true);
  assert.equal(isSceneDescriptionResourcePath('@novelos/skills/novel-writing/references/xianxia-scene-description.md'), true);
  assert.equal(isSceneDescriptionResourcePath('@novelos/skills/novel-writing/references/planning.md'), false);
});
