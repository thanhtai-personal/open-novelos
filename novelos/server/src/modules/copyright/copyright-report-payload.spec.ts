import type { Request } from 'express';
import { buildCopyrightReportInsert } from '@server/root/modules/copyright/copyright-report-payload';

describe('buildCopyrightReportInsert', () => {
  it('normalizes public copyright report data before persistence', () => {
    const request = {
      get: (name: string) =>
        ({
          'user-agent': 'Mozilla/5.0',
          'x-forwarded-for': '203.0.113.1, 10.0.0.1',
        })[name.toLowerCase()],
    } as Request;

    const payload = buildCopyrightReportInsert(
      {
        consentToProcess: true,
        copiedContent: '  Nội dung bị sao chép  ',
        email: '  Reader@Example.COM ',
        fullName: '  Nguyễn Văn A  ',
        infringementUrl: ' https://example.com/copy ',
        note: '  Ghi chú  ',
        screenshotUrl: '  https://example.com/screenshot.png  ',
      },
      request,
    );

    expect(payload).toEqual({
      copied_content: 'Nội dung bị sao chép',
      email: 'reader@example.com',
      full_name: 'Nguyễn Văn A',
      infringement_url: 'https://example.com/copy',
      ip_address: '203.0.113.1',
      note: 'Ghi chú',
      screenshot_url: 'https://example.com/screenshot.png',
      status: 'new',
      user_agent: 'Mozilla/5.0',
    });
  });
});
