import {
  buildChapterMarkdownExport,
  buildChapterPdfExport,
} from '@server/root/modules/admin/admin-chapter-export';

describe('buildChapterMarkdownExport', () => {
  it('builds a markdown file with copyright and provenance metadata', () => {
    const exported = buildChapterMarkdownExport({
      authorName: 'Lập Trình Thiên Đạo',
      canonicalUrl: 'https://example.com',
      chapterNumber: 1,
      content: 'Nội dung chương.\n',
      contentHash: 'hash-1',
      copyrightNotice: 'Không sao chép.',
      penName: 'Thiên Đạo',
      publishedAt: '2026-07-14T00:00:00.000Z',
      storySlug: 'demo-story',
      storyTitle: 'Demo Story',
      title: 'Đường đá Thiên Nam',
      updatedAt: '2026-07-14T01:00:00.000Z',
      version: 3,
    });

    expect(exported.fileName).toBe('demo-story-chuong-1.md');
    expect(exported.mimeType).toBe('text/markdown; charset=utf-8');
    expect(exported.content).toContain('# Demo Story - Chương 1');
    expect(exported.content).toContain('- Phiên bản: 3');
    expect(exported.content).toContain('- Mã hash: hash-1');
    expect(exported.content).toContain('Không sao chép.');
    expect(exported.content).toContain('Nội dung chương.');
  });
});

describe('buildChapterPdfExport', () => {
  it('builds a downloadable PDF file with provenance metadata', () => {
    const exported = buildChapterPdfExport({
      authorName: 'Lập Trình Thiên Đạo',
      canonicalUrl: 'https://example.com',
      chapterNumber: 1,
      content: 'Nội dung chương.\nDòng thứ hai.',
      contentHash: 'hash-1',
      copyrightNotice: 'Không sao chép.',
      penName: 'Thiên Đạo',
      publishedAt: '2026-07-14T00:00:00.000Z',
      storySlug: 'demo-story',
      storyTitle: 'Demo Story',
      title: 'Đường đá Thiên Nam',
      updatedAt: '2026-07-14T01:00:00.000Z',
      version: 3,
    });

    const pdf = Buffer.from(exported.contentBase64, 'base64').toString(
      'latin1',
    );

    expect(exported.fileName).toBe('demo-story-chuong-1.pdf');
    expect(exported.mimeType).toBe('application/pdf');
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('Version: 3');
    expect(pdf).toContain('Content hash: hash-1');
    expect(pdf).toContain('%%EOF');
  });
});
