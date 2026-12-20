import {
  buildReadingProgressPayload,
  mapReadingProgressRow,
} from '@server/root/modules/reading/reading-progress-record';

describe('reading progress record helpers', () => {
  it('builds a database payload with read time metadata', () => {
    const updatedAt = '2026-07-14T12:00:00.000Z';

    expect(
      buildReadingProgressPayload(
        {
          chapterNumber: 7,
          chapterSlug: 'chuong-7',
          chapterTitle: 'Chương 7',
          completed: true,
          deviceLabel: '  Chrome Desktop  ',
          readAt: '2026-07-14T11:59:00.000Z',
          readSeconds: 180,
          scrollPosition: 0.75,
          storySlug: 'demo-story',
        },
        'user-1',
        updatedAt,
      ),
    ).toMatchObject({
      chapter_number: 7,
      chapter_slug: 'chuong-7',
      chapter_title: 'Chương 7',
      completed: true,
      device_label: 'Chrome Desktop',
      read_at: '2026-07-14T11:59:00.000Z',
      read_seconds: 180,
      scroll_position: 0.75,
      story_slug: 'demo-story',
      updated_at: updatedAt,
      user_id: 'user-1',
    });
  });

  it('maps database read time fields back to API shape', () => {
    expect(
      mapReadingProgressRow({
        chapter_id: null,
        chapter_number: 7,
        chapter_slug: 'chuong-7',
        chapter_title: 'Chương 7',
        completed: false,
        device_label: null,
        id: 'progress-1',
        read_at: '2026-07-14T11:59:00.000Z',
        read_seconds: 120,
        scroll_position: '0.5',
        story_slug: 'demo-story',
        updated_at: '2026-07-14T12:00:00.000Z',
      }),
    ).toMatchObject({
      chapterSlug: 'chuong-7',
      readAt: '2026-07-14T11:59:00.000Z',
      readSeconds: 120,
      scrollPosition: 0.5,
    });
  });
});
