import assert from 'node:assert/strict';
import test from 'node:test';

import { selectChapterRegistryCard } from '../../engine/lib/story-runtime.mjs';

test('chapter có trong Draft registry luôn được dùng để viết, không cần active/Ready', () => {
  const result = selectChapterRegistryCard({
    rows: [{
      chapter: 2,
      title: 'Qua Cửa Giới Thiên Nam',
      summary: 'Tóm tắt hiện hành',
      pov: 'Lạc Tam Sơn',
    }],
  }, 2);

  assert.equal(result.configured, true);
  assert.equal(result.card?.title, 'Qua Cửa Giới Thiên Nam');
  assert.equal(result.card?.file, '.novelos/plans/chapter-list/draft.json');
  assert.equal(result.card?.sourceKind, 'draft-chapter-registry');
});

test('legacy enabled=false không còn khóa quyền viết nếu chapter vẫn tồn tại trong danh sách', () => {
  const result = selectChapterRegistryCard({
    rows: [{ chapter: 3, title: '', enabled: false }],
  }, 3);

  assert.equal(result.configured, true);
  assert.equal(result.card?.chapter, 3);
});

test('chapter không tồn tại trong Draft registry thì không được coi là chapter đã lên danh sách', () => {
  const result = selectChapterRegistryCard({
    rows: [{ chapter: 1, title: 'Chương một' }],
  }, 4);

  assert.deepEqual(result, { configured: true, card: null });
});
