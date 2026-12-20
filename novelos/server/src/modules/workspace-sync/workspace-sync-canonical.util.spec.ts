import { createHash } from 'node:crypto';
import { canonicalWorkspaceSyncRecordString } from '@server/root/modules/workspace-sync/workspace-sync-canonical.util';

describe('workspace sync canonicalization', () => {
  const baseRecord = {
    recordType: 'IDEA',
    subtype: 'IDEA',
    title: 'Cloud title',
    status: 'ACTIVE',
    sourceRef: 'ideas/items/58914f8f-aa36-550b-b78c-63ccc045c4f5.md',
    contentMd: '# Local heading\n\nMột possibility từ Cloud.\n',
    contentJson: null,
  };

  it('ignores NovelOS sync transport fields in canonical hashes', () => {
    const withEnvelope = {
      ...baseRecord,
      contentMd: `---\nnovelos:\n  syncId: "58914f8f-aa36-550b-b78c-63ccc045c4f5"\nnovelosSyncTitle: "Cloud title"\nnovelosSyncStatus: "ACTIVE"\nnovelosSyncSubtype: "IDEA"\nnovelosSyncNaturalHash: "transport-only"\n---\n\n${baseRecord.contentMd}`,
    };

    expect(hash(withEnvelope)).toBe(hash(baseRecord));
  });

  it('still changes the hash when author Markdown changes', () => {
    const changed = {
      ...baseRecord,
      contentMd: baseRecord.contentMd.replace(
        'Một possibility',
        'Một possibility tác giả đã sửa',
      ),
    };

    expect(hash(changed)).not.toBe(hash(baseRecord));
  });

  it('uses structured project data so JSON formatting does not create a false conflict', () => {
    const projectData = {
      recordType: 'PROJECT_DATA',
      subtype: 'SCENE_PLAN',
      title: 'Scene plan · Chapter 1',
      status: 'SYNC_STATE',
      sourceRef: '.novelos/plans/scenes/chapter-0001.json',
      contentMd: '{"title":"First","scenes":[]}',
      contentJson: { title: 'First', scenes: [] },
    };
    const reformatted = {
      ...projectData,
      contentMd: '{\n  "scenes": [],\n  "title": "First"\n}',
    };
    expect(hash(projectData)).toBe(hash(reformatted));
  });

  it('includes structured outline canon references in the document hash', () => {
    const outline = {
      recordType: 'DOCUMENT',
      subtype: 'ARC_OUTLINE',
      title: 'L1',
      status: 'APPROVED',
      sourceRef: 'outlines/l1.md',
      contentMd: '## 1. Opening\nA broad opening movement.',
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [
          {
            stableId: 'l1-001',
            type: 'macro',
            title: 'Opening',
            order: 1,
            references: [],
          },
        ],
      },
    };
    const linked = {
      ...outline,
      contentJson: {
        ...outline.contentJson,
        outlineUnits: [
          {
            ...outline.contentJson.outlineUnits[0],
            references: [
              {
                type: 'CANON',
                id: 'owner:document:fcd857e9-5097-5b89-802e-e23bac131e63',
                ownerId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
                sourcePath: 'canon/world.md',
              },
            ],
          },
        ],
      },
    };

    expect(hash(linked)).not.toBe(hash(outline));
  });
});

function hash(record: {
  recordType: string;
  subtype: string;
  title: string;
  status: string;
  sourceRef: string;
  contentMd: string;
  contentJson?: Record<string, unknown> | null;
}): string {
  return createHash('sha256')
    .update(canonicalWorkspaceSyncRecordString(record), 'utf8')
    .digest('hex');
}
