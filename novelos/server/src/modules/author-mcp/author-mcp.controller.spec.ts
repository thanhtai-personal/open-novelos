import { METHOD_METADATA } from '@nestjs/common/constants';
import { Logger } from '@nestjs/common';
import {
  ForbiddenException,
  RequestMethod,
  UnauthorizedException,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { AuthorMcpController } from '@server/root/modules/author-mcp/author-mcp.controller';
import { authenticatedOAuthTokenSessionId } from '@server/root/modules/author-mcp/author-mcp-chat-session';

function routeMethod(handlerName: 'handleGet' | 'handleDelete'): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(
    AuthorMcpController.prototype,
    handlerName,
  );
  const handler: unknown = descriptor?.value;
  expect(typeof handler).toBe('function');
  return Reflect.getMetadata(METHOD_METADATA, handler as object) as unknown;
}

function mockResponse() {
  return {
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    headersSent: false,
  };
}

const metadataUrl =
  'https://api.example.com/.well-known/oauth-protected-resource';
const challenge = `Bearer resource_metadata="${metadataUrl}", error="invalid_token", error_description="NovelOS authentication required"`;

describe('AuthorMcpController transport routes', () => {
  it('registers GET for the Streamable HTTP SSE probe', () => {
    expect(routeMethod('handleGet')).toBe(RequestMethod.GET);
  });

  it('registers DELETE for Streamable HTTP session termination', () => {
    expect(routeMethod('handleDelete')).toBe(RequestMethod.DELETE);
  });
});

describe('AuthorMcpController OAuth handshake', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(['handleGet', 'handle', 'handleDelete'] as const)(
    'challenges an anonymous %s request before initializing MCP',
    async (method) => {
      const mcp = {
        authenticate: jest.fn(),
        createServer: jest.fn(),
      };
      const controller = new AuthorMcpController(
        mcp as never,
        { mcpProtectedResourceMetadataUrl: metadataUrl } as never,
      );
      const response = mockResponse();
      await controller[method]({ headers: {} } as never, response as never);

      expect(response.status).toHaveBeenCalledWith(401);
      expect(response.setHeader).toHaveBeenCalledWith(
        'WWW-Authenticate',
        challenge,
      );
      expect(response.setHeader).toHaveBeenCalledWith(
        'Cache-Control',
        'no-store',
      );
      expect(mcp.authenticate).not.toHaveBeenCalled();
      expect(mcp.createServer).not.toHaveBeenCalled();
    },
  );

  it('challenges invalid OAuth access tokens without exposing the tool catalog', async () => {
    const mcp = {
      authenticate: jest
        .fn()
        .mockRejectedValue(new UnauthorizedException('Invalid token')),
      createServer: jest.fn(),
    };
    const controller = new AuthorMcpController(
      mcp as never,
      { mcpProtectedResourceMetadataUrl: metadataUrl } as never,
    );
    const response = mockResponse();

    await controller.handle(
      { headers: { authorization: 'Bearer invalid-token' } } as never,
      response as never,
    );

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      challenge,
    );
    expect(mcp.createServer).not.toHaveBeenCalled();
  });

  it('does not treat an author role restriction as a retryable OAuth challenge', async () => {
    const mcp = {
      authenticate: jest
        .fn()
        .mockRejectedValue(new ForbiddenException('Author required')),
      createServer: jest.fn(),
    };
    const controller = new AuthorMcpController(
      mcp as never,
      { mcpProtectedResourceMetadataUrl: metadataUrl } as never,
    );
    const response = mockResponse();
    await expect(
      controller.handle(
        { headers: { authorization: 'Bearer valid-session' } } as never,
        response as never,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(response.status).not.toHaveBeenCalled();
    expect(mcp.createServer).not.toHaveBeenCalled();
  });

  it('initializes MCP only after validating OAuth and binds the OAuth client ID', async () => {
    const author = { id: 'author-id' };
    const jwt = `header.${Buffer.from(JSON.stringify({ client_id: 'grok-client' })).toString('base64url')}.signature`;
    const request = {
      headers: { authorization: `Bearer ${jwt}` },
      body: { jsonrpc: '2.0', id: 1, method: 'initialize' },
    };
    const response = mockResponse();
    const server = {
      connect: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mcp = {
      authenticate: jest.fn().mockResolvedValue(author),
      createServer: jest.fn().mockReturnValue(server),
    };
    const handleRequest = jest
      .spyOn(StreamableHTTPServerTransport.prototype, 'handleRequest')
      .mockResolvedValue(undefined);
    jest
      .spyOn(StreamableHTTPServerTransport.prototype, 'close')
      .mockResolvedValue(undefined);
    const controller = new AuthorMcpController(
      mcp as never,
      { mcpProtectedResourceMetadataUrl: metadataUrl } as never,
    );

    await controller.handle(request as never, response as never);

    expect(mcp.authenticate).toHaveBeenCalledWith(request);
    expect(mcp.createServer).toHaveBeenCalledWith(
      author,
      'grok-client',
      authenticatedOAuthTokenSessionId(jwt),
      // No query options: existing clients keep the full toolset and JSON mirror.
      { toolset: 'full', textMode: 'json' },
    );
    expect(handleRequest).toHaveBeenCalledWith(request, response, request.body);
    expect(response.status).not.toHaveBeenCalledWith(401);
    expect(server.close).toHaveBeenCalled();
  });
  it('logs sanitized stage diagnostics when MCP transport handling fails', async () => {
    const author = { id: 'author-id' };
    const jwt = `header.${Buffer.from(JSON.stringify({ client_id: 'test-client' })).toString('base64url')}.signature`;
    const request = {
      method: 'POST',
      path: '/api/v1/mcp',
      headers: { authorization: `Bearer ${jwt}` },
      body: { jsonrpc: '2.0', id: 2, method: 'tools/call' },
    };
    const response = mockResponse();
    const server = {
      connect: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const mcp = {
      authenticate: jest.fn().mockResolvedValue(author),
      createServer: jest.fn().mockReturnValue(server),
    };
    const loggerError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    jest
      .spyOn(StreamableHTTPServerTransport.prototype, 'handleRequest')
      .mockRejectedValue(
        new Error('sensitive bearer token must not be logged'),
      );
    jest
      .spyOn(StreamableHTTPServerTransport.prototype, 'close')
      .mockResolvedValue(undefined);
    const controller = new AuthorMcpController(
      mcp as never,
      { mcpProtectedResourceMetadataUrl: metadataUrl } as never,
    );

    await controller.handle(request as never, response as never);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      jsonrpc: '2.0',
      error: { code: -32603, message: 'Internal MCP error' },
      id: null,
    });
    expect(loggerError).toHaveBeenCalledTimes(1);
    const diagnostic = String(loggerError.mock.calls[0]?.[0]);
    expect(diagnostic).toContain('"event":"author_mcp_transport_failed"');
    expect(diagnostic).toContain('"stage":"handle_request"');
    expect(diagnostic).toContain('"errorType":"Error"');
    expect(diagnostic).toContain('"method":"POST"');
    expect(diagnostic).toContain('"/api/v1/mcp"');
    expect(diagnostic).not.toContain('sensitive bearer token');
    expect(diagnostic).not.toContain(jwt);
    expect(server.close).toHaveBeenCalled();
  });
});
