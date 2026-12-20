import { createHash } from 'node:crypto';
import { buildAdminChapterPayload } from '@server/root/modules/admin/admin-chapter-payload';

describe('buildAdminChapterPayload', () => {
  it('maps chapter publication, SEO, canonical, and version metadata', () => {
    const payload = buildAdminChapterPayload(
      {
        accessType: 'paid_then_free',
        canonicalUrl: 'https://demo-story.vn/truyen/t/chuong-1',
        chapterNumber: 1,
        content: 'Nội dung chương.',
        editNote: 'Bản biên tập đầu.',
        excerpt: 'Trích đoạn.',
        freePublishAt: '2026-07-21T00:00:00.000Z',
        hasAudio: true,
        hasRelatedExtra: true,
        metaDescription: 'Meta description',
        metaTitle: 'Meta title',
        paidPublishAt: '2026-07-14T00:00:00.000Z',
        priceCredit: 12,
        slug: 'chuong-1',
        status: 'scheduled',
        storyId: 'fe02f3b7-1b7d-52cf-bfa8-58c26d9315b4',
        syndicationPublishAt: '2026-07-28T00:00:00.000Z',
        title: 'Chương 1',
      },
      'admin-id',
    );

    const contentHash = createHash('sha256')
      .update('Nội dung chương.')
      .digest('hex');
    expect(payload.chapter).toMatchObject({
      access_type: 'paid_then_free',
      canonical_url: 'https://demo-story.vn/truyen/t/chuong-1',
      content_hash: contentHash,
      edited_by: 'admin-id',
      free_publish_at: '2026-07-21T00:00:00.000Z',
      has_audio: true,
      has_related_extra: true,
      meta_description: 'Meta description',
      meta_title: 'Meta title',
      paid_publish_at: '2026-07-14T00:00:00.000Z',
      syndication_publish_at: '2026-07-28T00:00:00.000Z',
    });
    expect(payload.version).toEqual({
      content: 'Nội dung chương.',
      content_hash: contentHash,
      edit_note: 'Bản biên tập đầu.',
    });
  });
});
