import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(scriptDir,'../..');
const genres=[
  'xianxia','wuxia','classical','historical','palace-intrigue','fantasy','urban','romance',
  'mystery','horror','military','apocalypse','sci-fi','cyberpunk','game-system','school-youth',
];
const p0Genres=new Set(['xianxia','classical','apocalypse','mystery']);
const files=['SKILL.md','skill.index.json','lexicon.yml','register.yml','pronouns.yml','imagery.yml','verbs.yml','dialogue.yml','cliches.yml','avoid.yml','examples.md','tests.yml'];
const metrics=[
  'natural_vietnamese','genre_fit','character_voice','register_fit','terminology_consistency',
  'translationese_rate','foreign_word_rate','cliche_rate','sentence_variety','dialogue_naturalness','imagery_repetition',
];

for (const genre of genres) {
  const root=path.join(appRoot,'skills',`genre-${genre}-vi`);
  for (const file of files) await fsp.access(path.join(root,file));
  const entrypoint=await fsp.readFile(path.join(root,'SKILL.md'),'utf8');
  assert.match(entrypoint,/## Runtime capsule/u,`${genre}/SKILL.md thiếu runtime capsule`);
  assert.match(entrypoint,/Lexicon ưu tiên:/u,`${genre}/SKILL.md thiếu lexicon hydrate được`);
  const index=JSON.parse(await fsp.readFile(path.join(root,'skill.index.json'),'utf8'));
  assert.deepEqual(index.indexing.languages,['vi']);
  assert.ok(index.indexing.genres.includes(genre));
  assert.equal(index.indexing.canModifyProse,true);
  assert.equal(index.indexing.canModifyCanon,false);
  assert.equal(index.indexing.canCommitState,false);
  assert.ok(index.indexing.runtimeStages.every((stage)=>['writer','critic','reviser'].includes(stage)));
  const pack=JSON.parse(await fsp.readFile(path.join(root,'pack.json'),'utf8'));
  assert.equal(pack.provenance.policy,'first-party-curated');
  assert.equal(pack.provenance.sourceManifest,'docs/writing-intelligence/sources.json');

  // JSON is valid YAML, giving the runtime a dependency-free, executable
  // benchmark format instead of checking unparsed indentation with regexes.
  const benchmark=JSON.parse(await fsp.readFile(path.join(root,'tests.yml'),'utf8'));
  assert.equal(benchmark.genre,genre);
  assert.ok(benchmark.cases.length>=2,`${genre} cần cả case rewrite và no_change`);
  assert.ok(benchmark.cases.some((row)=>row.expectedOutputMode==='clean_rewrite'));
  assert.ok(benchmark.cases.some((row)=>row.expectedOutputMode==='no_change'));
  for (const row of benchmark.cases) {
    assert.ok(row.input);
    assert.ok(row.context);
    assert.ok(row.mustPreserve.length>0);
    assert.ok(row.mustNotAdd.length>0);
    assert.ok(row.blockers.length>0);
    assert.equal(row.provenance,'novelos-internal-curation');
    for (const metric of metrics) assert.ok(Object.hasOwn(row.metrics,metric),`${genre}/${row.id} thiếu metric ${metric}`);
  }

  if (p0Genres.has(genre)) {
    const lexicon=JSON.parse(await fsp.readFile(path.join(root,'lexicon.yml'),'utf8'));
    assert.ok(lexicon.entries.length>=6,`${genre} cần curated lexical entries`);
    for (const entry of lexicon.entries) {
      assert.ok(entry.term);
      assert.ok(entry.meaning);
      assert.ok(entry.register);
      assert.ok(entry.sourceProvenance.includes('novelos-internal-curation'));
    }
  }
}

const schema=JSON.parse(await fsp.readFile(path.join(appRoot,'engine','schemas','genre-pack.schema.json'),'utf8'));
assert.equal(schema.title,'NovelOS Vietnamese Genre Pack');
assert.ok(schema.required.includes('genre'));
assert.ok(schema.required.includes('runtimeStages'));
assert.ok(schema.required.includes('provenance'));
assert.equal(schema.properties.provenance.required.includes('policy'),true);
assert.equal(schema.properties.provenance.required.includes('sourceManifest'),true);

const sourceManifest=JSON.parse(await fsp.readFile(path.join(appRoot,'docs','writing-intelligence','sources.json'),'utf8'));
assert.equal(sourceManifest.schemaVersion,'1.0');
for (const sourceId of ['vietnamese-humanizer','vietnamese-writer-skill','sourman-dev-xianxia-prompt','yinmu-writer-skill']) {
  assert.ok(sourceManifest.sources.some((row)=>row.id===sourceId),`Thiếu source ${sourceId}`);
}
const humanizerSource=sourceManifest.sources.find((row)=>row.id==='vietnamese-humanizer');
assert.equal(humanizerSource.license.status,'verified');
assert.equal(humanizerSource.integration.mode,'adapt-with-attribution');
for (const sourceId of ['vietnamese-writer-skill','sourman-dev-xianxia-prompt','yinmu-writer-skill']) {
  const source=sourceManifest.sources.find((row)=>row.id===sourceId);
  assert.equal(source.integration.redistributionAllowed,false,`${sourceId} không được copy khi license chưa đủ rõ`);
}

const proseCore=await fsp.readFile(path.join(appRoot,'skills','novelos-vietnamese-prose-core','SKILL.md'),'utf8');
for (const contract of ['biên bản bảo toàn','DIAGNOSE','REWRITE','NO_CHANGE','NEEDS_AUTHOR_DECISION']) {
  assert.match(proseCore,new RegExp(contract,'iu'),`Vietnamese core thiếu ${contract}`);
}
assert.match(proseCore,/references\/preservation-and-intervention\.md/u);

const translationese=await fsp.readFile(path.join(appRoot,'skills','novelos-translationese-cleaner-vi','SKILL.md'),'utf8');
assert.match(translationese,/false positive/iu);
assert.match(translationese,/không phải danh sách từ cấm/iu);
assert.match(translationese,/references\/patterns-and-false-positives\.md/u);

for (const [slug,expectedModes] of [
  ['novelos-vietnamese-prose-core',['clean_rewrite','no_change']],
  ['novelos-translationese-cleaner-vi',['clean_rewrite','review_comment','no_change']],
]) {
  const benchmark=JSON.parse(await fsp.readFile(path.join(appRoot,'skills',slug,'tests.yml'),'utf8'));
  assert.equal(benchmark.schemaVersion,'2.0');
  for (const mode of expectedModes) {
    assert.ok(benchmark.cases.some((row)=>row.expectedOutputMode===mode),`${slug} thiếu benchmark ${mode}`);
  }
  for (const row of benchmark.cases) {
    assert.ok(row.mustPreserve.length>0);
    assert.ok(row.mustNotAdd.length>0);
    assert.ok(row.blockers.length>0);
    assert.equal(row.provenance,'novelos-internal-curation');
  }
}

console.log(JSON.stringify({ok:true,contract:'vietnamese-writing-skill-system',genrePacks:genres.length},null,2));
