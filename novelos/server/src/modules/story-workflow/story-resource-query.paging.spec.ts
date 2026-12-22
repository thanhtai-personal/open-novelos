import { BadRequestException } from '@nestjs/common';
import { pageResourceMarkdown } from '@server/root/modules/story-workflow/story-resource-query.util';

describe('pageResourceMarkdown', () => {
  const revision = '2026-10-28T14:00:00Z';
  const body = 'Đạo pháp và nhân quả:\n'.repeat(1800) + 'KẾT THÚC';

  it('reads an idea exceeding 16000 chars losslessly with continuation offsets', () => {
    expect(body.length).toBeGreaterThan(16_000);
    const chunks: string[] = [];
    let offset = 0;
    for (let i = 0; i < 8; i++) {
      const page = pageResourceMarkdown(
        body,
        { contentOffset: offset, maxChars: 10_000, expectedRevision: revision },
        16_000,
        revision,
      );
      chunks.push(page.contentMd);
      expect(page.contentTotalChars).toBe(body.length);
      if (page.nextContentOffset === null) break;
      expect(page.nextContentOffset).toBeGreaterThan(offset);
      offset = page.nextContentOffset;
    }
    expect(chunks.join('')).toBe(body);
    expect(chunks.join('').endsWith('KẾT THÚC')).toBe(true);
  });

  it('pages motifs past the old 12000 chars without introducing ellipses', () => {
    let offset = 0;
    const parts: string[] = [];
    while (offset < body.length) {
      const page = pageResourceMarkdown(
        body,
        { contentOffset: offset, expectedRevision: revision },
        12_000,
        revision,
      );
      parts.push(page.contentMd);
      if (page.nextContentOffset === null) break;
      offset = page.nextContentOffset;
    }
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.join('')).toBe(body);
    expect(parts.join('').endsWith('KẾT THÚC')).toBe(true);
  });

  it('accepts a 64000-char page for long chapters', () => {
    const page = pageResourceMarkdown(body, { maxChars: 64_000 });
    expect(page.contentMd).toBe(body);
    expect(page.nextContentOffset).toBeNull();
  });

  it('rejects invalid ranges or a stale revision', () => {
    expect(() => pageResourceMarkdown(body, { contentOffset: -1 })).toThrow(
      BadRequestException,
    );
    expect(() => pageResourceMarkdown(body, { maxChars: 64_001 })).toThrow(
      BadRequestException,
    );
    expect(() =>
      pageResourceMarkdown(
        body,
        { expectedRevision: 'stale' },
        16_000,
        revision,
      ),
    ).toThrow(BadRequestException);
  });
});
