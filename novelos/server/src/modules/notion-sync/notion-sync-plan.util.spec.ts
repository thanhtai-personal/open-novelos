import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';
import {
  buildNotionPullPlan,
  buildNotionPushPlan,
} from '@server/root/modules/notion-sync/notion-sync-plan.util';

const cloudRecord: WorkspaceStorageRecord = {
  syncId: 'c8d2026e-cc3f-5423-9735-86e97f1278a8',
  recordType: 'DOCUMENT',
  subtype: 'chapter',
  title: 'Chapter',
  sourceRef: 'manuscript/chapter.md',
  status: 'DRAFT',
  contentMd: 'cloud content',
  contentJson: null,
  contentHash: 'cloud-hash',
  revision: 2,
};

const remoteRecord: WorkspaceStorageRecord = {
  ...cloudRecord,
  contentMd: 'notion content',
  contentHash: 'notion-hash',
};

const base = new Map([
  [
    cloudRecord.syncId,
    {
      syncId: cloudRecord.syncId,
      pageId: 'page-id',
      contentHash: 'base-hash',
    },
  ],
]);

describe('Notion sync planner', () => {
  it('blocks a push when both Cloud and Notion changed after the shared base', () => {
    const plan = buildNotionPushPlan(
      [cloudRecord],
      [
        {
          pageId: 'page-id',
          managed: true,
          safeToSync: true,
          lastEditedAt: null,
          record: remoteRecord,
        },
      ],
      base,
    );

    expect(plan.actions[0].action).toBe('CONFLICT');
    expect(plan.conflicts[0].reason).toBe('BOTH_SIDES_CHANGED');
  });

  it('imports a Notion change when Cloud still matches the shared base', () => {
    const plan = buildNotionPullPlan(
      [{ ...cloudRecord, contentHash: 'base-hash' }],
      [
        {
          pageId: 'page-id',
          managed: true,
          safeToSync: true,
          lastEditedAt: null,
          record: remoteRecord,
        },
      ],
      base,
    );

    expect(plan.actions[0].action).toBe('UPDATE');
    expect(plan.conflicts).toHaveLength(0);
  });

  it('never overwrites an unbound Notion page during a push', () => {
    const plan = buildNotionPushPlan(
      [cloudRecord],
      [
        {
          pageId: 'unbound-page',
          managed: false,
          safeToSync: true,
          lastEditedAt: null,
          record: { ...remoteRecord, syncId: cloudRecord.syncId },
        },
      ],
      new Map(),
    );

    expect(plan.actions[0].action).toBe('CONFLICT');
    expect(plan.conflicts[0].reason).toBe('NOTION_PAGE_NOT_OWNED');
  });

  it('blocks pages with unsupported blocks or a damaged NovelOS marker', () => {
    const plan = buildNotionPullPlan(
      [],
      [
        {
          pageId: 'page-id',
          managed: true,
          safeToSync: false,
          lastEditedAt: null,
          record: remoteRecord,
        },
      ],
      new Map(),
    );

    expect(plan.actions[0].action).toBe('CONFLICT');
    expect(plan.conflicts[0].reason).toBe('NOTION_CONTENT_UNSUPPORTED');
  });

  it('blocks duplicate Notion copies of the same NovelOS record in either direction', () => {
    const duplicateRemote = [
      {
        pageId: 'page-id',
        managed: true,
        safeToSync: true,
        lastEditedAt: null,
        record: remoteRecord,
      },
      {
        pageId: 'replacement-page-id',
        managed: true,
        safeToSync: true,
        lastEditedAt: null,
        record: remoteRecord,
      },
    ];

    for (const plan of [
      buildNotionPushPlan([cloudRecord], duplicateRemote, base),
      buildNotionPullPlan([cloudRecord], duplicateRemote, base),
    ]) {
      expect(plan.actions).toEqual([
        { action: 'CONFLICT', syncId: cloudRecord.syncId, title: 'Chapter' },
      ]);
      expect(plan.conflicts[0].reason).toBe('NOTION_DUPLICATE_SYNC_ID');
    }
  });
});
