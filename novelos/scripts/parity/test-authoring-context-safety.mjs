import assert from 'node:assert/strict';
import {
  memoryRowMatchesKnowledgeVersion,
  parseSectionContextDirective,
  sectionVisibleAtChapter,
  selectPreferredChapterProsePaths,
} from '../../engine/lib/story-runtime.mjs';

const directive=parseSectionContextDirective('<!-- NOVELOS-CONTEXT: authorOnly=true; availableFromChapter=310; availableUntilChapter=330; povRevealFromChapter=325 -->');
assert.deepEqual(directive,{
  authorOnly:true,
  availableFromChapter:310,
  availableUntilChapter:330,
  povRevealFromChapter:325,
});
assert.equal(parseSectionContextDirective('ordinary prose'),null);

const gated={availableFromChapter:310,availableUntilChapter:330};
assert.equal(sectionVisibleAtChapter(gated,2),false);
assert.equal(sectionVisibleAtChapter(gated,310),true);
assert.equal(sectionVisibleAtChapter(gated,325),true);
assert.equal(sectionVisibleAtChapter(gated,331),false);
assert.equal(sectionVisibleAtChapter({},2),true);

assert.equal(memoryRowMatchesKnowledgeVersion({contextKnowledgeVersion:'old'},'new'),false);
assert.equal(memoryRowMatchesKnowledgeVersion({},'new'),false);
assert.equal(memoryRowMatchesKnowledgeVersion({contextKnowledgeVersion:'old',settledKnowledgeVersion:'new'},'new'),true);
assert.equal(memoryRowMatchesKnowledgeVersion({knowledgeVersion:'new'},'new'),true);
assert.equal(memoryRowMatchesKnowledgeVersion({knowledgeVersion:'new'},null),false);


assert.deepEqual(
  selectPreferredChapterProsePaths([
    'manuscript/raw/00007_Chuong-7-cu--01.md',
    'manuscript/drafts/00007_Chuong-7-moi.md',
  ]),
  ['manuscript/drafts/00007_Chuong-7-moi.md'],
  'Draft CURRENT phải chặn Raw legacy cùng chương khỏi continuity context.'
);
assert.deepEqual(
  selectPreferredChapterProsePaths([
    'manuscript/ready/00007_Chuong-7--ready-001.md',
    'manuscript/ready/00007_Chuong-7--ready-003.md',
    'manuscript/ready/00007_Chuong-7--ready-002.md',
  ]),
  ['manuscript/ready/00007_Chuong-7--ready-003.md'],
  'Nếu không có Draft, Ready snapshot mới nhất phải thắng snapshot cũ.'
);
assert.deepEqual(
  selectPreferredChapterProsePaths([
    'manuscript/raw/00007_Chuong-7--02.md',
    'manuscript/raw/00007_Chuong-7--01.md',
  ]),
  [
    'manuscript/raw/00007_Chuong-7--01.md',
    'manuscript/raw/00007_Chuong-7--02.md',
  ],
  'Nếu chỉ có Raw, phải giữ đủ các segment liên tục của chương.'
);

console.log(JSON.stringify({ok:true,contract:'authoring-context-safety'},null,2));
