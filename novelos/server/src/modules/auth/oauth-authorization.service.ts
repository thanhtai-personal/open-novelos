import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { getAccessTokenFromRequest } from '@server/root/common/supabase/request-token.util';
import { AuthService } from '@server/root/modules/auth/auth.service';

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

@Injectable()
export class OAuthAuthorizationService {
  constructor(
    private readonly config: AppConfigService,
    private readonly auth: AuthService,
  ) {}

  async details(request: Request, authorizationId: string): Promise<unknown> {
    await this.auth.requireAuthor(request);
    const payload = await this.call(request, authorizationId, 'GET');
    this.assertAllowedClient(payload);
    return payload;
  }

  async decide(
    request: Request,
    authorizationId: string,
    action: 'approve' | 'deny',
  ): Promise<unknown> {
    await this.auth.requireAuthor(request);
    if (action === 'approve') {
      const details = await this.call(request, authorizationId, 'GET');
      this.assertAllowedClient(details);
    }
    return this.call(request, `${authorizationId}/consent`, 'POST', { action });
  }

  async listGrants(request: Request): Promise<unknown[]> {
    await this.auth.requireAuthor(request);
    const payload = await this.callGrantApi(request, 'GET');
    if (!isUnknownArray(payload)) {
      throw new BadRequestException('OAUTH_GRANTS_RESPONSE_INVALID');
    }
    return payload;
  }

  async revokeGrant(request: Request, clientId: string): Promise<{ ok: true }> {
    await this.auth.requireAuthor(request);
    await this.callGrantApi(request, 'DELETE', clientId);
    return { ok: true };
  }

  private assertAllowedClient(payload: unknown): void {
    if (!payload || typeof payload !== 'object') {
      throw new BadRequestException('OAUTH_AUTHORIZATION_FAILED');
    }
    const record = payload as Record<string, unknown>;
    const candidate =
      typeof record.redirect_uri === 'string'
        ? record.redirect_uri
        : typeof record.redirect_url === 'string'
          ? record.redirect_url
          : null;
    if (!candidate || !this.isAllowedRedirect(candidate)) {
      throw new BadRequestException('OAUTH_CLIENT_REDIRECT_NOT_ALLOWED');
    }
  }

  private isAllowedRedirect(value: string): boolean {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') return false;
      const hostname = url.hostname.toLowerCase();
      const allowedHosts = this.config.mcpOAuthAllowedRedirectHosts ?? [
        'chatgpt.com',
        'openai.com',
      ];
      return allowedHosts.some(
        (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`),
      );
    } catch {
      return false;
    }
  }

  private async call(
    request: Request,
    path: string,
    method: 'GET' | 'POST',
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    if (!this.config.supabaseUrl || !this.config.supabaseAnonKey) {
      throw new ServiceUnavailableException('Supabase OAuth is not configured');
    }
    const token = getAccessTokenFromRequest(request, this.config.supabaseUrl);
    const response = await fetch(
      `${this.config.supabaseUrl.replace(/\/+$/u, '')}/auth/v1/oauth/authorizations/${encodeURI(path)}`,
      {
        method,
        headers: {
          apikey: this.config.supabaseAnonKey,
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const payload = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!response.ok) {
      throw new BadRequestException({
        code: 'OAUTH_AUTHORIZATION_FAILED',
        message:
          typeof payload?.message === 'string'
            ? payload.message
            : 'OAuth authorization request failed',
        details: {},
      });
    }
    return payload;
  }

  private async callGrantApi(
    request: Request,
    method: 'GET' | 'DELETE',
    clientId?: string,
  ): Promise<unknown> {
    if (!this.config.supabaseUrl || !this.config.supabaseAnonKey) {
      throw new ServiceUnavailableException('Supabase OAuth is not configured');
    }
    const token = getAccessTokenFromRequest(request, this.config.supabaseUrl);
    const url = new URL(
      `${this.config.supabaseUrl.replace(/\/+$/u, '')}/auth/v1/user/oauth/grants`,
    );
    if (clientId) url.searchParams.set('client_id', clientId);
    const response = await fetch(url.toString(), {
      method,
      headers: {
        apikey: this.config.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    const payload: unknown =
      response.status === 204
        ? null
        : ((await response.json().catch(() => null)) as unknown);
    if (!response.ok) {
      const record =
        payload && typeof payload === 'object'
          ? (payload as Record<string, unknown>)
          : null;
      throw new BadRequestException({
        code: 'OAUTH_GRANT_OPERATION_FAILED',
        message:
          typeof record?.message === 'string'
            ? record.message
            : 'OAuth grant operation failed',
        details: {},
      });
    }
    return payload;
  }
}
