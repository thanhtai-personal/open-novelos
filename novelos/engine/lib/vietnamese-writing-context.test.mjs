import assert from 'node:assert/strict';

import {
  buildVietnameseWritingContext,
  normalizeRevisionMode,
  registerHintForScene,
  recentRepetitionSignals,
} from '@novelos/root/engine/lib/vietnamese-skill-runtime.mjs';

const writingMemory={
  craftSignals:[
    {facet:'phrases_recently_overused',observation:'“khẽ” lặp dày',chapterRefs:[18,19]},
    {facet:'character_gesture_overuse',observation:'nhân vật thường siết tay',chapterRefs:[17,19]},
    {facet:'continuity',observation:'không phải repetition',chapterRefs:[19]},
  ],
};
assert.deepEqual(Object.keys(recentRepetitionSignals(writingMemory)),[
  'phrases_recently_overused','character_gesture_overuse','metaphor_overuse','scene_opening_pattern',
  'scene_ending_pattern','dialogue_tags','favorite_adjectives',
]);
assert.equal(recentRepetitionSignals(writingMemory).phrases_recently_overused.length,1);

assert.equal(registerHintForScene({purpose:'Hai người nói chuyện trong bếp'}),'colloquial');
assert.equal(registerHintForScene({purpose:'Đọc chiếu lệnh trước triều'}),'archaic');
assert.equal(registerHintForScene({purpose:'Giao thủ trên lôi đài'}),'concise');
assert.equal(registerHintForScene({location:'Đại điện tông môn'}),'classical');
assert.equal(registerHintForScene({purpose:'Hiệu chỉnh lò phản ứng'}),'technical');

assert.equal(normalizeRevisionMode('deep'),'DEEP');
assert.equal(normalizeRevisionMode('unknown'),'NORMAL');

const context=buildVietnameseWritingContext({
  project:'fixture-project',query:'Viết cảnh điều tra tiên hiệp',primaryGenre:'xianxia',secondaryGenres:['mystery'],
  styleProfile:['cinematic','restrained'],register:'neutral-classical',characters:['AN_NINH'],
  sceneGoal:'Tìm manh mối',sceneConflict:'Bị trưởng lão cản',sceneOutcome:'Lấy được mảnh ngọc',
  location:'Đại điện',time:'đêm',canonConstraints:['Không lộ hung thủ'],forbiddenChanges:['Không đổi POV'],
  projectGlossary:{preferred:{network:['mạng liên lạc']},protectedTerms:['Neural Deck']},
  lexicalContext:{
    schemaVersion:'1.0',activeGenres:['xianxia','mystery'],projectGlossaryPrecedence:true,
    entries:[{genre:'xianxia',term:'tu luyện',sourceProvenance:['novelos-internal-curation']}],
    excludedByProjectGlossary:[],diagnostics:[],
  },
  recentProseSamples:['Đoạn gần nhất'],writingMemory,revisionMode:'LIGHT',
});
assert.equal(context.project,'fixture-project');
assert.deepEqual(context.genre,['xianxia','mystery']);
assert.equal(context.register,'neutral-classical');
assert.equal(context.revisionMode,'LIGHT');
assert.equal(context.contextPackageCount,1);
assert.deepEqual(context.authorityOrder,[
  'canon','project_glossary','character_voice','scene_requirement','project_style','genre_pack','vietnamese_core','generic_suggestions',
]);
assert.equal(context.recentRepetition.phrases_recently_overused.length,1);
assert.equal(context.lexicalContext.entries[0].term,'tu luyện');
assert.equal(context.lexicalContext.projectGlossaryPrecedence,true);

console.log(JSON.stringify({ok:true,contract:'vietnamese-writing-context'},null,2));
