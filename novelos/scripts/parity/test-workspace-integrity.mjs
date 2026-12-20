import './studio-typescript-loader.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';

const filesApi = await import('../../web/src/modules/workspace-sync/infrastructure/local-workspace-files.ts');
const local = await import('../../web/src/modules/workspace-sync/infrastructure/local-workspace.ts');
const { syncItemFingerprint } = await import('../../web/src/modules/workspace-sync/domain/sync-fingerprint.ts');
const { isSafeWorkspacePath } = await import('../../shared/story-markdown/markdown-utils.mjs');

// File System Access fixture models buffered commit, failure and concurrent edits.
function workspace(initial = {}) {
  const files = new Map(Object.entries(initial));
  const state = { files, failWrite: false, aborted: 0, beforeOpen: null };
  const directory = (prefix = '') => ({
    async getDirectoryHandle(name) { return directory(prefix + name + '/'); },
    async getFileHandle(name, options) {
      const key = prefix + name;
      if (!files.has(key)) {
        if (!options.create) throw new DOMException('missing', 'NotFoundError');
        files.set(key, '');
      }
      return {
        async getFile() { return { text: async () => files.get(key) }; },
        async createWritable() {
          state.beforeOpen?.(key);
          let pending = '';
          return {
            async write(value) { pending = value; if (state.failWrite) throw new Error('disk full'); },
            async close() { files.set(key, pending); },
            async abort() { state.aborted += 1; },
          };
        },
      };
    },
    async removeEntry(name) { files.delete(prefix + name); },
  });
  return { ...state, state, handle: directory(), manifest: { workspaceId: 'fixture' } };
}

test('failed buffered write aborts and preserves previous file', async () => {
  const w = workspace({ 'canon/a.md': 'old' });
  w.state.failWrite = true;
  await assert.rejects(filesApi.writeWorkspaceText(w.handle, 'canon/a.md', 'new', 'old'), /disk full/);
  assert.equal(w.files.get('canon/a.md'), 'old');
  assert.equal(w.state.aborted, 1);
});

test('edit arriving between preview/open cannot be committed over', async () => {
  const w = workspace({ 'canon/a.md': 'old' });
  w.state.beforeOpen = (key) => w.files.set(key, 'author edit');
  await assert.rejects(filesApi.writeWorkspaceText(w.handle, 'canon/a.md', 'cloud', 'old'), /LOCAL_SYNC_CONFLICT/);
  assert.equal(w.files.get('canon/a.md'), 'author edit');
});

test('creation and deletion respect expected absence/content', async () => {
  const w = workspace({ 'canon/a.md': 'other record' });
  await assert.rejects(filesApi.writeWorkspaceText(w.handle, 'canon/a.md', 'new', null), /LOCAL_SYNC_CONFLICT/);
  await assert.rejects(filesApi.trashWorkspaceFile(w.handle, 'canon/a.md', 'stale'), /LOCAL_SYNC_CONFLICT/);
  assert.equal(w.files.get('canon/a.md'), 'other record');
});

test('cloud source cannot write web projection, runtime, or traversal', async () => {
  for (const sourceRef of ['web/data/chapters/a.md', '.novelos/secret.md', 'canon/../../web/a.md', '/canon/a.md']) {
    await assert.rejects(local.writeLocalSyncRecord(workspace(), { sourceRef }), /UNSAFE_SYNC_SOURCE/);
  }
  for (const sourceRef of ['/a.md', '../a.md', 'a/../b.md', 'C:\\a.md']) assert.equal(isSafeWorkspacePath(sourceRef), false);
});

test('cloud rename detects destination collision before writing either file', async () => {
  const id = '45710e6e-79a5-513f-914d-8a260d758423';
  const incoming = await local.parseLocalWorkspaceRecord('canon/b.md', '# Cloud\n\nBody', id);
  const w = workspace({ 'canon/a.md': 'old', 'canon/b.md': 'unrelated' });
  await assert.rejects(local.writeLocalSyncRecord(w, incoming, 'canon/a.md', 'old'), /LOCAL_SYNC_CONFLICT/);
  assert.equal(w.files.get('canon/a.md'), 'old');
  assert.equal(w.files.get('canon/b.md'), 'unrelated');
});

test('write parses and verifies the new record before mutating storage', async () => {
  const incoming = await local.parseLocalWorkspaceRecord('canon/a.md', '# Cloud\n\nBody', '45710e6e-79a5-513f-914d-8a260d758423');
  const w = workspace();
  await assert.rejects(local.writeLocalSyncRecord(w, { ...incoming, contentHash: 'wrong' }), /Không parse/);
  assert.equal(w.files.size, 0);
  const written = await local.writeLocalSyncRecord(w, incoming);
  assert.equal(written.contentHash, incoming.contentHash);
});

test('outlines and timelines in newly created workspaces round-trip through parser', async () => {
  for (const [sourceRef, subtype] of [['outlines/a.md', 'ARC_OUTLINE'], ['timelines/a.md', 'TIMELINE']]) {
    const record = await local.parseLocalWorkspaceRecord(sourceRef, '# Source\n\nBody');
    assert.equal(record.subtype, subtype);
  }
});

test('raw/ready snapshots cannot be overwritten through sync', async () => {
  const path = 'manuscript/ready/00001_Chuong-1--ready-001.md';
  const record = await local.parseLocalWorkspaceRecord(path, '# Chương 1\n\nNew', '45710e6e-79a5-513f-914d-8a260d758423');
  const w = workspace({ [path]: 'snapshot' });
  await assert.rejects(local.writeLocalSyncRecord(w, record, path, 'snapshot'), /IMMUTABLE_MANUSCRIPT/);
  await assert.rejects(local.deleteLocalSyncRecord(w, path, 'snapshot'), /IMMUTABLE_MANUSCRIPT/);
  assert.equal(w.files.get(path), 'snapshot');
});

test('resolver fingerprint changes when concurrent conflict inputs or mapping change', () => {
  const item = { syncId: 'id', action: 'CONFLICT', reason: 'BOTH_CHANGED', local: { contentHash: 'h', contentMd: 'old', localPath: 'canon/a.md' }, cloud: { contentHash: 'c', revision: 3 }, mapping: { baseHash: 'b' } };
  const before = syncItemFingerprint(item);
  for (const changed of [
    { ...item, local: { ...item.local, contentMd: 'edited' } },
    { ...item, cloud: { ...item.cloud, revision: 4 } },
    { ...item, mapping: { baseHash: 'changed' } },
  ]) assert.notEqual(syncItemFingerprint(changed), before);
});
