import assert from 'node:assert/strict';

import {
  composeVietnameseSkillRoute,
  normalizeVietnameseSkillMetadata,
  resolveGenreSelection,
} from '@novelos/root/engine/lib/vietnamese-skill-runtime.mjs';

const metadata=normalizeVietnameseSkillMetadata({
  languages:['vi'],
  genres:['xianxia'],
  compatibleWith:['novelos-vietnamese-prose-core'],
  conflictsWith:['machine-translation-output'],
  requires:['novelos-vietnamese-prose-core'],
  runtimeStages:['vietnamese_final'],
  supportedModes:['POLISH'],
  capabilityClass:'TRANSFORMATION',
  mutationScopes:['prose'],
  canModifyProse:true,
  canModifyCanon:true,
  canCommitState:true,
});

assert.deepEqual(metadata.languages,['vi']);
assert.deepEqual(metadata.genres,['xianxia']);
assert.deepEqual(metadata.runtimeStages,['vietnamese_final']);
assert.deepEqual(metadata.allowedStages,['VIETNAMESE_FINAL']);
assert.deepEqual(metadata.supportedModes,['POLISH']);
assert.equal(metadata.capabilityClass,'TRANSFORMATION');
assert.deepEqual(metadata.mutationScopes,['prose']);
assert.equal(metadata.canModifyProse,true);
assert.equal(metadata.canModifyCanon,false,'Craft metadata must never grant canon authority');
assert.equal(metadata.canCommitState,false,'Craft metadata must never grant settlement authority');
assert.deepEqual(
  normalizeVietnameseSkillMetadata({allowedStages:['scene_planner','writing_eval','packaging']}).allowedStages,
  ['SCENE_PLANNER','WRITING_EVAL','PACKAGING'],
);

assert.deepEqual(
  resolveGenreSelection({query:'Viết cảnh điều tra trong truyện tiên hiệp',primaryGenre:'xianxia',secondaryGenres:['mystery']}),
  ['xianxia','mystery'],
);

const writer=composeVietnameseSkillRoute({
  taskType:'write_chapter',
  query:'Một trận giao thủ trong đại điện tông môn',
  primaryGenre:'xianxia',
  secondaryGenres:['mystery'],
  writingFacets:['combat','sect_scenery'],
});
assert.equal(writer.workflowOwner,'runtime');
assert.equal(writer.contextPackageCount,1);
assert.ok(writer.capabilities.every(row=>!row.stages.includes('writer') || !/vietnamese-prose-core|translationese-cleaner|vietnamese-word-choice/.test(row.sourceRef)));
assert.ok(writer.capabilities.some(row=>row.sourceRef==='@novelos/skills/vietnamese-native-prose/SKILL.md' && row.stages.includes('vietnamese_final')));
assert.ok(writer.capabilities.some((row)=>row.sourceRef==='@novelos/skills/genre-xianxia-vi/SKILL.md'));
assert.ok(writer.capabilities.some((row)=>row.sourceRef==='@novelos/skills/action-combat/SKILL.md'));
assert.ok(writer.capabilities.every((row)=>row.canModifyCanon===false && row.canCommitState===false));

const critic=composeVietnameseSkillRoute({taskType:'writing_feedback',query:'Rà văn convert và cliché',primaryGenre:'xianxia'});
assert.ok(!critic.capabilities.some(row=>row.sourceRef.includes('translationese-cleaner')||row.sourceRef.includes('cliche-detector')));
assert.ok(critic.capabilities.every((row)=>row.stages.includes('critic')));

console.log(JSON.stringify({ok:true,contract:'vietnamese-skill-runtime'},null,2));

const english=composeVietnameseSkillRoute({taskType:'write_chapter',outputLanguage:'en',writingFacets:['combat']});
assert.ok(!english.capabilities.some(x=>x.stages.includes('vietnamese_final')));
const dialog=composeVietnameseSkillRoute({taskType:'write_chapter',outputLanguage:'vi',writingFacets:['dialogue','translationese','relationship']});
assert.ok(dialog.capabilities.filter(x=>x.stages.includes('vietnamese_final')).length<=3);
assert.ok(dialog.capabilities.some(x=>x.sourceRef.includes('novelos-vietnamese-addressing')));

const englishXianxia=composeVietnameseSkillRoute({
  taskType:'write_chapter',outputLanguage:'en',primaryGenre:'xianxia',writingFacets:['combat'],
});
assert.ok(!englishXianxia.capabilities.some(x=>/\/genre-xianxia-vi\/|\/vietnamese-native-prose\//.test(x.sourceRef)));
