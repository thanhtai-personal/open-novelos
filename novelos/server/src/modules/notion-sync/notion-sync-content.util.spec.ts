import {
  buildNotionPageChildren,
  hasOnlySupportedNotionBlocks,
  isNovelOsMetadataToggle,
  markdownToBlocks,
  notionBlocksToMarkdown,
  parseNotionSyncMarker,
} from '@server/root/modules/notion-sync/notion-sync-content.util';

describe('Notion sync content mapping', () => {
  it('round-trips NovelOS identity metadata and supported markdown blocks', () => {
    const record = {
      syncId: '4c823322-557d-5767-857a-1e47a54e303f',
      recordType: 'DOCUMENT' as const,
      subtype: 'chapter',
      title: 'A chapter',
      sourceRef: 'manuscript/chapter-1.md',
      status: 'DRAFT',
      contentMd: '# Opening\n\nA paragraph.\n- a choice\n- [x] done',
      contentJson: null,
      contentHash: 'hash',
    };
    const children = buildNotionPageChildren(record, 'project-sync-id');
    const toggle = children[0];
    const nested = toggle.toggle as { children: Record<string, unknown>[] };
    const metadata = {
      ...toggle,
      toggle: {
        ...(toggle.toggle as Record<string, unknown>),
        children: nested.children,
      },
    } as Record<string, unknown>;

    expect(parseNotionSyncMarker([metadata])).toMatchObject({
      syncId: record.syncId,
      projectSyncId: 'project-sync-id',
      sourceRef: record.sourceRef,
      contentJson: null,
    });
    expect(
      notionBlocksToMarkdown(children.slice(1) as Record<string, unknown>[]),
    ).toBe(record.contentMd);
  });

  it('keeps markdown checkboxes as to-do blocks and chunks long text safely', () => {
    const [todo] = markdownToBlocks('- [x] complete');
    expect(todo.type).toBe('to_do');
    const [paragraph] = markdownToBlocks('x'.repeat(4000));
    expect(
      (paragraph.paragraph as { rich_text: unknown[] }).rich_text,
    ).toHaveLength(3);
  });

  it('fails closed when Notion content contains unsupported nested blocks', () => {
    expect(
      hasOnlySupportedNotionBlocks([
        { type: 'paragraph', has_children: false },
        { type: 'table', has_children: true },
      ]),
    ).toBe(false);
    expect(
      isNovelOsMetadataToggle([
        {
          type: 'toggle',
          toggle: {
            rich_text: [{ plain_text: 'Renamed metadata' }],
            children: [
              {
                type: 'code',
                code: {
                  rich_text: [{ plain_text: 'NOVELOS_SYNC_V1:1/1:bad' }],
                },
              },
            ],
          },
        },
      ]),
    ).toBe(true);
  });
});
