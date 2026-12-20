import assert from 'node:assert/strict';

import { assessKnowledgeVersionFreshness } from './story-runtime.mjs';

assert.deepEqual(
  assessKnowledgeVersionFreshness({
    contextKnowledgeVersion: 'knowledge-a',
    currentKnowledgeVersion: 'knowledge-b',
    currentChangedFiles: [{ path: 'manuscript/drafts/chuong-0002.md', change: 'modified' }],
    declaredChangedFiles: ['manuscript/drafts/chuong-0002.md'],
  }),
  { fresh: false, rebaseAllowed: true, undeclaredChanges: [] },
  'A task may rebase only when every source change is a declared task output.',
);

assert.deepEqual(
  assessKnowledgeVersionFreshness({
    contextKnowledgeVersion: 'knowledge-a',
    currentKnowledgeVersion: 'knowledge-b',
    currentChangedFiles: [
      { path: 'manuscript/drafts/chuong-0002.md', change: 'modified' },
      { path: 'canon/CURRENT.md', change: 'modified' },
    ],
    declaredChangedFiles: ['manuscript/drafts/chuong-0002.md'],
  }),
  { fresh: false, rebaseAllowed: false, undeclaredChanges: ['canon/CURRENT.md'] },
  'A source change outside the task must block settlement rather than be silently rebased.',
);

assert.deepEqual(
  assessKnowledgeVersionFreshness({
    contextKnowledgeVersion: 'knowledge-a',
    currentKnowledgeVersion: 'knowledge-a',
    currentChangedFiles: [],
    declaredChangedFiles: [],
  }),
  { fresh: true, rebaseAllowed: false, undeclaredChanges: [] },
);

console.log('context-freshness: PASS');
