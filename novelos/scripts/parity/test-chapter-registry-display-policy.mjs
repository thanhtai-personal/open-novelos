import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  chapterRegistryRowsForMode,
  resolveChapterRegistryDisplayMode,
} from '../../web/src/modules/studio/presentation/utils/chapterRegistryDisplayPolicy.mjs';

const sourceRows = [{ chapter: 1, title: 'Source mới' }];
const draftRows = [{ chapter: 1, title: 'Draft cũ' }];

test('source CURRENT mới được hiển thị mặc định khi Draft dùng fingerprint cũ', () => {
  const view = { draftSourceChanged: true, sourceRows, draftRows };
  const mode = resolveChapterRegistryDisplayMode(view);

  assert.equal(mode, 'source');
  assert.equal(chapterRegistryRowsForMode(view, mode)[0].title, 'Source mới');
});

test('vẫn cho phép tác giả chuyển sang xem Draft cũ để đối chiếu', () => {
  const view = { draftSourceChanged: true, sourceRows, draftRows };
  const mode = resolveChapterRegistryDisplayMode(view, 'draft');

  assert.equal(mode, 'draft');
  assert.equal(chapterRegistryRowsForMode(view, mode)[0].title, 'Draft cũ');
});

test('khi Draft đã khớp source thì luôn trở lại chế độ Draft', () => {
  const view = { draftSourceChanged: false, sourceRows, draftRows };

  assert.equal(resolveChapterRegistryDisplayMode(view, 'source'), 'draft');
});

test('sync source làm mới cache chapter registry đang hiển thị', () => {
  const hookSource = fs.readFileSync(new URL(
    '../../web/src/modules/studio/presentation/hooks/useStudioActions.ts',
    import.meta.url,
  ), 'utf8');

  assert.match(hookSource, /invalidateQueries\(\{ queryKey: chapterRegistryQueryKeys\.view\(projectId\) \}\)/);
});
