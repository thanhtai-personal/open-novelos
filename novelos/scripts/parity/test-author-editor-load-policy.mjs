import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authoringWorkspaceIdentity,
  isAuthoringWorkspaceQueryEnabled,
  resolveAuthorChapterSelection,
  resolveAuthorEditorLoadState,
  shouldRetryAuthoringWorkspaceQuery,
} from '../../web/src/modules/authoring/queries/authoring-query-policy.mjs';

test('không tải workspace khi registry chưa có chương để soạn', () => {
  assert.equal(isAuthoringWorkspaceQueryEnabled('demo-story', undefined), false);
  assert.equal(isAuthoringWorkspaceQueryEnabled('demo-story', 0), false);
});

test('chỉ tải workspace khi có project và chương hợp lệ', () => {
  assert.equal(isAuthoringWorkspaceQueryEnabled('', 1), false);
  assert.equal(isAuthoringWorkspaceQueryEnabled('demo-story', 1), true);
});

test('lỗi tải workspace không bị retry vì lỗi nghiệp vụ không tự hồi phục', () => {
  assert.equal(shouldRetryAuthoringWorkspaceQuery(0, new Error('Chương chưa có trong danh sách')), false);
  assert.equal(shouldRetryAuthoringWorkspaceQuery(3, new Error('Network error')), false);
});

test('registry trống không khóa editor; workspace vẫn có thể mở freeform', () => {
  assert.equal(resolveAuthorEditorLoadState({
    registryPending: false,
    chapterCount: 0,
    workspacePending: true,
    hasWorkspace: false,
    hasError: false,
  }), 'loading');
});

test('editor chỉ loading trong lúc registry hoặc workspace hợp lệ đang tải', () => {
  assert.equal(resolveAuthorEditorLoadState({
    registryPending: true,
    chapterCount: 0,
    workspacePending: false,
    hasWorkspace: false,
    hasError: false,
  }), 'loading');
  assert.equal(resolveAuthorEditorLoadState({
    registryPending: false,
    chapterCount: 1,
    workspacePending: true,
    hasWorkspace: false,
    hasError: false,
  }), 'loading');
});

test('editor ưu tiên lỗi và nhận biết workspace sẵn sàng', () => {
  assert.equal(resolveAuthorEditorLoadState({
    registryPending: false,
    chapterCount: 1,
    workspacePending: false,
    hasWorkspace: false,
    hasError: true,
  }), 'error');
  assert.equal(resolveAuthorEditorLoadState({
    registryPending: false,
    chapterCount: 1,
    workspacePending: false,
    hasWorkspace: true,
    hasError: false,
  }), 'ready');
});

test('workspace identity không đổi khi background refetch chỉ trả content mới', () => {
  const before = authoringWorkspaceIdentity('demo-story', {
    chapter: 1,
    draftPath: 'manuscript/drafts/00001_Chuong-1.md',
    content: 'bản trước',
  });
  const after = authoringWorkspaceIdentity('demo-story', {
    chapter: 1,
    draftPath: 'manuscript/drafts/00001_Chuong-1.md',
    content: 'bản server vừa refetch',
  });
  assert.equal(after, before);
});

test('workspace identity đổi khi thực sự chuyển draft/chương', () => {
  const chapterOne = authoringWorkspaceIdentity('demo-story', {
    chapter: 1,
    draftPath: 'manuscript/drafts/00001_Chuong-1.md',
  });
  const chapterTwo = authoringWorkspaceIdentity('demo-story', {
    chapter: 2,
    draftPath: 'manuscript/drafts/00002_Chuong-2.md',
  });
  assert.notEqual(chapterTwo, chapterOne);
});

test('thêm chapter mới không đổi chapter đang được chọn', () => {
  const initial = [{ chapter: 1 }];
  const afterAppend = [{ chapter: 1 }, { chapter: 2 }];
  assert.equal(resolveAuthorChapterSelection(1, initial), 1);
  assert.equal(resolveAuthorChapterSelection(1, afterAppend), 1);
  assert.equal(resolveAuthorChapterSelection(2, afterAppend), 2);
});

test('chapter đang chọn không bị ép fallback chỉ vì Draft list không có row', () => {
  assert.equal(resolveAuthorChapterSelection(2, [{ chapter: 1 }, { chapter: 2 }]), 2);
  assert.equal(resolveAuthorChapterSelection(2, [{ chapter: 1 }, { chapter: 3 }]), 2);
  assert.equal(resolveAuthorChapterSelection(undefined, []), 1);
});
