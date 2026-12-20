import {
  Delete,
  Get,
  Logger,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import {
  buildAuthorMcpAuthChallenge,
  resolveAuthorMcpRequestBaseUrl,
} from '@server/root/modules/author-mcp/author-mcp-oauth';
import { authenticatedOAuthTokenSessionId } from '@server/root/modules/author-mcp/author-mcp-chat-session';
import { parseAuthorMcpToolset } from '@server/root/modules/author-mcp/author-mcp-tool-tiers';
import { parseAuthorMcpTextMode } from '@server/root/modules/author-mcp/author-mcp-tool-result';
import {
  authorMcpOAuthClientId,
  AuthorMcpService,
} from '@server/root/modules/author-mcp/author-mcp.service';

@PublicApi()
@V1Controller('mcp')
export class AuthorMcpController {
  private readonly logger = new Logger(AuthorMcpController.name);

  constructor(
    private readonly mcp: AuthorMcpService,
    private readonly config: AppConfigService,
  ) {}

  @Get()
  async handleGet(
    @ApiRequest() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.handleTransport(request, response);
  }

  @Post()
  async handle(
    @ApiRequest() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.handleTransport(request, response);
  }

  @Delete()
  async handleDelete(
    @ApiRequest() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.handleTransport(request, response);
  }

  private async handleTransport(
    request: Request,
    response: Response,
  ): Promise<void> {
    // MCP clients initiate OAuth discovery from the HTTP 401 challenge.
    // Returning a successful anonymous initialize would make Grok report
    // "Connected" without a token and fail only when a tool is called.
    const authorization = request.headers.authorization;
    if (!authorization || !/^Bearer\s+\S+$/iu.test(authorization)) {
      this.requireOAuth(request, response);
      return;
    }

    let user: Awaited<ReturnType<AuthorMcpService['authenticate']>>;
    try {
      user = await this.mcp.authenticate(request);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.requireOAuth(request, response);
        return;
      }
      // Author role errors and upstream failures are not login challenges.
      throw error;
    }

    const token = authorization.replace(/^Bearer\s+/iu, '');
    // Opt-in token savings; defaults keep existing clients working.
    // ?toolset=core lists core tools only (others run through gateway tools).
    // ?text=summary drops the JSON mirror of structuredContent from content.
    const server = this.mcp.createServer(
      user,
      authorMcpOAuthClientId(token),
      authenticatedOAuthTokenSessionId(token),
      {
        toolset: parseAuthorMcpToolset(request.query?.toolset),
        textMode: parseAuthorMcpTextMode(request.query?.text),
      },
    );
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    let transportStage: 'connect' | 'handle_request' = 'connect';
    try {
      await server.connect(transport);
      transportStage = 'handle_request';
      await transport.handleRequest(request, response, request.body);
    } catch (error) {
      // Keep diagnostics useful without logging bearer tokens, request bodies,
      // upstream error messages, or other potentially sensitive payloads.
      this.logger.error(
        JSON.stringify({
          event: 'author_mcp_transport_failed',
          stage: transportStage,
          errorType: error instanceof Error ? error.name : typeof error,
          method: request.method,
          path: request.path,
        }),
      );
      if (!response.headersSent) {
        response.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP error' },
          id: null,
        });
      }
    } finally {
      await transport.close();
      await server.close();
    }
  }

  private requireOAuth(request: Request, response: Response): void {
    response.setHeader(
      'WWW-Authenticate',
      buildAuthorMcpAuthChallenge(
        this.config,
        resolveAuthorMcpRequestBaseUrl(request),
      ),
    );
    response.setHeader('Cache-Control', 'no-store');
    response.status(401).json({
      error: 'invalid_token',
      error_description: 'NovelOS OAuth authentication required',
    });
  }
}
