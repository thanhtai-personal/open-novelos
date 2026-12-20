export type ChapterMarkdownExportInput = {
  authorName: string;
  canonicalUrl: string | null;
  chapterNumber: number;
  content: string;
  contentHash: string | null;
  copyrightNotice: string | null;
  penName: string | null;
  publishedAt: string | null;
  storySlug: string;
  storyTitle: string;
  title: string;
  updatedAt: string | null;
  version: number;
};

export type ChapterMarkdownExport = {
  content: string;
  fileName: string;
  mimeType: 'text/markdown; charset=utf-8';
};

export type ChapterPdfExport = {
  contentBase64: string;
  fileName: string;
  mimeType: 'application/pdf';
};

export function buildChapterMarkdownExport(
  input: ChapterMarkdownExportInput,
): ChapterMarkdownExport {
  const lines = [
    `# ${input.storyTitle} - Chương ${input.chapterNumber}: ${input.title}`,
    '',
    `- Tác giả: ${input.penName || input.authorName}`,
    `- Phiên bản: ${input.version}`,
    `- Mã hash: ${input.contentHash ?? 'chưa có'}`,
    `- Ngày phát hành: ${input.publishedAt ?? 'chưa phát hành'}`,
    `- Ngày cập nhật: ${input.updatedAt ?? 'chưa cập nhật'}`,
    `- URL chính thức: ${input.canonicalUrl ?? 'chưa cấu hình'}`,
    '',
    input.copyrightNotice ?? 'Bản quyền thuộc về tác giả/chủ sở hữu nội dung.',
    '',
    '---',
    '',
    input.content.trimEnd(),
    '',
  ];

  return {
    content: lines.join('\n'),
    fileName: `${sanitizeFilePart(input.storySlug)}-chuong-${input.chapterNumber}.md`,
    mimeType: 'text/markdown; charset=utf-8',
  };
}

export function buildChapterPdfExport(
  input: ChapterMarkdownExportInput,
): ChapterPdfExport {
  const title = `${input.storyTitle} - Chapter ${input.chapterNumber}: ${input.title}`;
  const lines = [
    title,
    '',
    `Author: ${input.penName || input.authorName}`,
    `Version: ${input.version}`,
    `Content hash: ${input.contentHash ?? 'not available'}`,
    `Published at: ${input.publishedAt ?? 'not published'}`,
    `Updated at: ${input.updatedAt ?? 'not updated'}`,
    `Canonical URL: ${input.canonicalUrl ?? 'not configured'}`,
    '',
    input.copyrightNotice ?? 'All rights reserved by the author/content owner.',
    '',
    ...input.content.split(/\r?\n/),
  ];
  const pdf = createSimplePdf(lines);

  return {
    contentBase64: pdf.toString('base64'),
    fileName: `${sanitizeFilePart(input.storySlug)}-chuong-${input.chapterNumber}.pdf`,
    mimeType: 'application/pdf',
  };
}

function sanitizeFilePart(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
}

function createSimplePdf(lines: string[]) {
  const objects: string[] = [];
  const content = buildPdfContentStream(lines);
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objects.push(
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  );
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push(
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
  );

  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function buildPdfContentStream(lines: string[]) {
  const visibleLines = lines.flatMap((line) => wrapLine(toWinAnsi(line), 88));
  const commands = ['BT', '/F1 10 Tf', '50 790 Td', '14 TL'];
  for (const line of visibleLines.slice(0, 52)) {
    commands.push(`(${escapePdfText(line)}) Tj`, 'T*');
  }
  commands.push('ET');
  return commands.join('\n');
}

function toWinAnsi(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?');
}

function wrapLine(value: string, width: number) {
  if (!value.trim()) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of value.split(/\s+/)) {
    if (`${current} ${word}`.trim().length > width) {
      lines.push(current);
      current = word;
    } else {
      current = `${current} ${word}`.trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

function escapePdfText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}
