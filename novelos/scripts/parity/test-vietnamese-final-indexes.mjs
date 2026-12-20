import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const skillsRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../skills');
const micro=[
  'novelos-character-voice-vi',
  'novelos-dialogue-naturalness-vi',
  'novelos-emotional-showing-vi',
  'novelos-cliche-detector-vi',
  'novelos-foreign-word-auditor-vi',
  'novelos-metaphor-control-vi',
  'novelos-prose-rhythm-vi',
  'novelos-register-control-vi',
  'novelos-sentence-variety-vi',
  'novelos-translationese-cleaner-vi',
  'novelos-verb-precision-vi',
  'novelos-vietnamese-addressing',
  'novelos-vietnamese-prose-core',
  'novelos-vietnamese-word-choice',
];
for (const slug of micro) {
  const base=path.join(skillsRoot,slug);
  const index=JSON.parse(await fs.readFile(path.join(base,'skill.index.json'),'utf8'));
  const skill=await fs.readFile(path.join(base,'SKILL.md'),'utf8');
  assert.ok(index.version>=3,slug+' has an outdated skill version');
  assert.deepEqual(index.indexing.runtimeStages,['vietnamese_final'],
    slug+' must never hydrate for Writer/Critic/Reviser');
  assert.deepEqual(index.indexing.allowedStages,['VIETNAMESE_FINAL']);
  assert.deepEqual(index.indexing.supportedModes,['POLISH']);
  assert.equal(index.indexing.canModifyCanon,false);
  assert.equal(index.indexing.canCommitState,false);
  assert.match(skill,/Plan 02 stage override/u,slug+' is missing the routing clarification');
}
const native=JSON.parse(await fs.readFile(
 path.join(skillsRoot,'vietnamese-native-prose/skill.index.json'),'utf8'));
assert.deepEqual(native.indexing.runtimeStages,['vietnamese_final']);
assert.deepEqual(native.indexing.requires,[],
 'Final orchestrator cannot bulk-require the entire Vietnamese family');
console.log(JSON.stringify({ok:true,contract:'vietnamese-final-micro-skills',count:micro.length}));
