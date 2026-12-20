import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAPTER_LIST_CRAFT_CONTRACT,
  chapterListContextBudget,
  estimatePromptTokens,
  fitChapterListContext,
  outlineNodesForPrompt,
  selectChapterListPromptProfile,
  splitChapterRange,
} from '../../engine/lib/chapter-list-batching.mjs';

test('chọn bộ câu lệnh theo max context của route AI', () => {
  const compact = selectChapterListPromptProfile(8_192);
  const balanced = selectChapterListPromptProfile(16_384);
  const rich = selectChapterListPromptProfile(32_768);

  assert.equal(compact.id, 'compact');
  assert.equal(compact.maxChaptersPerBatch, 1);
  assert.equal(balanced.id, 'balanced');
  assert.equal(balanced.maxChaptersPerBatch, 3);
  assert.equal(rich.id, 'rich');
  assert.equal(rich.maxChaptersPerBatch, 6);
  assert.notEqual(compact.systemInstruction, balanced.systemInstruction);
  assert.notEqual(balanced.requestRules, rich.requestRules);
  for (const profile of [compact, balanced, rich]) {
    assert.doesNotMatch(`${profile.systemInstruction} ${profile.requestRules}`, /freeform|mảng rỗng/iu);
    assert.match(profile.requestRules, /outlineNodeIds/iu);
  }
});

test('profile compact bỏ metadata nặng nhưng giữ chuỗi nhân quả thiết yếu', () => {
  const node = {
    id: 'P1-A', title: 'Mở đầu', status: 'READY', actionChain: 'A → B', turningPoint: 'Đảo chiều',
    climax: 'Cao trào', continuityIn: 'Trạng thái vào', continuityOut: 'Trạng thái ra',
    canonNodeIds: ['CANON-1'], debugPayload: 'x'.repeat(20_000),
  };
  const compact = outlineNodesForPrompt([node], selectChapterListPromptProfile(8_192));
  const balanced = outlineNodesForPrompt([node], selectChapterListPromptProfile(16_384));

  assert.equal(compact[0].actionChain, 'A → B');
  assert.equal(compact[0].continuityOut, 'Trạng thái ra');
  assert.equal(compact[0].debugPayload, undefined);
  assert.equal(balanced[0].debugPayload.length, 20_000);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(balanced).length / 10);
});

test('chia dải chương dài thành request nhỏ, liên tục và không chồng lấn', () => {
  assert.deepEqual(splitChapterRange(1, 10), [
    { from: 1, to: 3 },
    { from: 4, to: 6 },
    { from: 7, to: 9 },
    { from: 10, to: 10 },
  ]);
  assert.deepEqual(splitChapterRange(8, 8), [{ from: 8, to: 8 }]);
});

test('co context theo toàn bộ prompt và chừa ngân sách output cho model 16k', () => {
  const numCtx = 16_384;
  const fixedPrompt = 'F'.repeat(20_000);
  const oversizedContext = `${'H'.repeat(30_000)}
${'T'.repeat(28_565)}`;
  const contextChars = chapterListContextBudget({ numCtx, fixedPrompt });
  const fitted = fitChapterListContext(oversizedContext, contextChars, numCtx);
  const estimatedTokens = estimatePromptTokens(`${fixedPrompt}${fitted}`);

  assert.ok(fitted.length < oversizedContext.length);
  assert.match(fitted, /CONTEXT ĐÃ RÚT GỌN/);
  assert.ok(fitted.startsWith('H'));
  assert.ok(fitted.endsWith('T'));
  assert.ok(estimatedTokens <= Math.floor(numCtx * 0.72));
});

test('không cắt context khi prompt đã nằm trong ngân sách', () => {
  const context = 'Context ngắn và đủ dùng.';
  const budget = chapterListContextBudget({ numCtx: 16_384, fixedPrompt: 'Yêu cầu' });
  assert.equal(fitChapterListContext(context, budget, 16_384), context);
});

test('chapter-list profiles require dramatic function and causal progression at every context size', () => {
  for (const profile of [
    selectChapterListPromptProfile(8_192),
    selectChapterListPromptProfile(16_384),
    selectChapterListPromptProfile(32_768),
  ]) {
    const rules = `${profile.systemInstruction} ${profile.requestRules}`;
    assert.match(rules, /chức năng kịch tính riêng|chức năng riêng/iu);
    assert.match(rules, /mục tiêu|mong muốn/iu);
    assert.match(rules, /xung đột|lực cản/iu);
    assert.match(rules, /bước ngoặt|lựa chọn/iu);
    assert.match(rules, /cái giá|hệ quả/iu);
    assert.match(rules, /trạng thái/iu);
    assert.match(rules, /không lặp|không dùng cùng một công thức/iu);
  }
});

test('craft contract is embedded in the actual chapter-list prompt and remains compact', async () => {
  const runtime = await (await import('node:fs/promises')).readFile(new URL('../../engine/lib/ollama-runtime.mjs', import.meta.url), 'utf8');
  assert.match(runtime, /CHAPTER_LIST_CRAFT_CONTRACT/);
  assert.ok(runtime.includes('${CHAPTER_LIST_CRAFT_CONTRACT}'));
  assert.ok(CHAPTER_LIST_CRAFT_CONTRACT.length < 2_000);
});

test('craft contract covers progression, independent subplots, pacing and natural endings without quotas', () => {
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /trạng thái cụ thể/iu);
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /tuyến phụ/iu);
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /nhân vật chính/iu);
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /không ép mọi chương dùng cliffhanger/iu);
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /Không tăng số chương/iu);
  assert.match(CHAPTER_LIST_CRAFT_CONTRACT, /CURRENT \\+ APPROVED/iu);
  const compact = selectChapterListPromptProfile(8_192);
  const node = { id:'L3-1', title:'Arc', decisiveChoice:'Chọn ở lại', consequence:'Mất cơ hội', relationshipMovement:'Đồng môn đổi lòng tin', subplotMovement:'Phe phụ tự hành động', entryState:'Nợ cũ', exitState:'Nợ tăng' };
  const compactNode = outlineNodesForPrompt([node], compact)[0];
  assert.equal(compactNode.decisiveChoice, node.decisiveChoice);
  assert.equal(compactNode.consequence, node.consequence);
  assert.equal(compactNode.relationshipMovement, node.relationshipMovement);
  assert.equal(compactNode.subplotMovement, node.subplotMovement);
  assert.equal(compactNode.entryState, node.entryState);
  assert.equal(compactNode.exitState, node.exitState);
});
