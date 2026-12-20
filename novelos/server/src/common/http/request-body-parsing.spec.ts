import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureRequestBodyParsing } from '@server/root/common/http/request-body-parsing';

describe('configureRequestBodyParsing', () => {
  it('configures a bounded JSON limit above the known 160 KB sync payload', () => {
    const use = jest.fn().mockReturnThis();
    const useBodyParser = jest.fn().mockReturnThis();
    const app = {
      use,
      useBodyParser,
    } as unknown as NestExpressApplication;

    configureRequestBodyParsing(app, 512_000, {
      path: '/api/v1/mcp',
      jsonBodyLimitBytes: 2_500_000,
    });

    expect(use).toHaveBeenCalledWith('/api/v1/mcp', expect.any(Function));
    expect(useBodyParser).toHaveBeenCalledWith('json', { limit: 512_000 });
    expect(useBodyParser).toHaveBeenCalledWith('urlencoded', {
      extended: true,
      limit: 512_000,
    });
  });
});
