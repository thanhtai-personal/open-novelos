import { createHash } from 'crypto';
import { buildDuplicatedChapterDraft } from '@server/root/modules/admin/admin-chapter-copy';

describe('buildDuplicatedChapterDraft', () => {
  it('creates a safe draft copy without publication timing', () => {
    const copy = buildDuplicatedChapterDraft(
      {
        access_type: 'paid',
        canonical_url: 'https://example.test/old',
        chapter_number: 7,
        content: 'Nội dung chương gốc.',
        excerpt: 'Trích đoạn.',
        id: 'source-chapter-id',
        meta_description: 'Meta description',
        meta_title: 'Meta title',
        price_credit: 12,
        story_id: 'story-id',
      },
      {
        chapterNumber: 8,
        slug: 'chuong-8-ban-sao',
        title: 'Chương 8 bản sao',
      },
      'admin-id',
      '2026-07-14T00:00:00.000Z',
    );

    const expectedHash = createHash('sha256')
      .update('Nội dung chương gốc.')
      .digest('hex');

    expect(copy.chapter).toMatchObject({
      access_type: 'paid',
      chapter_number: 8,
      content_hash: expectedHash,
      edited_by: 'admin-id',
      price_credit: 12,
      slug: 'chuong-8-ban-sao',
      status: 'draft',
      story_id: 'story-id',
      title: 'Chương 8 bản sao',
      version: 1,
    });
    expect(copy.chapter).not.toHaveProperty('paid_publish_at');
    expect(copy.chapter).not.toHaveProperty('published_at');
    expect(copy.version).toMatchObject({
      content_hash: expectedHash,
      edit_note: 'Duplicated from chapter 7',
      version: 1,
    });
    expect(copy.auditMetadata).toEqual({
      sourceChapterId: 'source-chapter-id',
      sourceChapterNumber: 7,
    });
  });
});
