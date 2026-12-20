import { UnauthorizedException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { GlobalHttpExceptionFilter } from '@server/root/common/filters/global-http-exception.filter';

function createHost(originalUrl = '/api/v1/media/voice/transcriptions') {
  const response = {
    getHeader: jest.fn(() => undefined),
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  const request = {
    headers: {},
    method: 'POST',
    originalUrl,
    url: originalUrl,
  };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as ArgumentsHost;

  return { host, response };
}

describe('GlobalHttpExceptionFilter', () => {
  it('preserves UnauthorizedException status for voice transcription errors', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, response } = createHost();

    filter.catch(new UnauthorizedException({ error: 'Unauthorized' }), host);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Unauthorized',
        path: '/api/v1/media/voice/transcriptions',
        statusCode: 401,
      }),
    );
  });

  it('preserves the 413 status emitted by the JSON body parser', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, response } = createHost();
    const error = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });

    filter.catch(error, host);

    expect(response.status).toHaveBeenCalledWith(413);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'request entity too large',
        path: '/api/v1/media/voice/transcriptions',
        statusCode: 413,
      }),
    );
  });

  it('hides unexpected internal errors and strips the query string', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, response } = createHost(
      '/api/v1/auth/callback?code=secret-code&state=secret-state',
    );
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);

    try {
      filter.catch(new Error('postgres password leaked'), host);

      expect(response.status).toHaveBeenCalledWith(500);
      expect(response.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Internal Server Error',
          path: '/api/v1/auth/callback',
          statusCode: 500,
        }),
      );
      expect(response.json).not.toHaveBeenCalledWith(
        expect.objectContaining({ error: 'postgres password leaked' }),
      );
      expect(warn).toHaveBeenCalledWith(
        '[api-error]',
        expect.not.objectContaining({ error: 'postgres password leaked' }),
      );
      expect(JSON.stringify(warn.mock.calls)).not.toContain(
        'postgres password leaked',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it('does not reflect an unsafe client request id into response headers', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, response } = createHost();
    const request = (
      host.switchToHttp() as unknown as {
        getRequest: () => { headers: Record<string, string> };
      }
    ).getRequest();
    request.headers['x-request-id'] = `${'x'.repeat(101)}\r\nX-Leak: true`;

    filter.catch(new UnauthorizedException('nope'), host);

    const generated = response.setHeader.mock.calls[0]?.[1];
    expect(typeof generated).toBe('string');
    expect(generated).not.toContain('\r');
    expect(generated).not.toContain('\n');
    expect(generated).toMatch(/^[0-9a-f-]{36}$/u);
  });
});
