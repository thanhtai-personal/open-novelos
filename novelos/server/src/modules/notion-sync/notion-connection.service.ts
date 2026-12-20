import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import {
  decryptNotionCredential,
  encryptNotionCredential,
} from '@server/root/modules/notion-sync/notion-credential-crypto.util';
import { NotionApiClientService } from '@server/root/modules/notion-sync/notion-api-client.service';
import { NotionSyncDataAccess } from '@server/root/modules/notion-sync/notion-sync.data-access';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class NotionConnectionService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly data: NotionSyncDataAccess,
    private readonly notion: NotionApiClientService,
  ) {}

  async status(request: Request) {
    const user = await this.auth.requireAuthor(request);
    return this.statusForUser(user.id);
  }

  async statusForUser(userId: string) {
    const row = await this.data.getConnection(userId);
    return {
      configured: this.isConfigured(),
      connected: Boolean(row),
      workspaceId: row?.notion_workspace_id ?? null,
      workspaceName: row?.notion_workspace_name ?? null,
      workspaceIcon: row?.notion_workspace_icon ?? null,
      connectedAt: row?.updated_at ?? null,
    };
  }

  async start(request: Request) {
    const user = await this.auth.requireAuthor(request);
    if (!this.isConfigured()) {
      throw new BadRequestException('NOTION_OAUTH_NOT_CONFIGURED');
    }
    const state = randomBytes(32).toString('base64url');
    await this.data.createOAuthState({
      stateHash: sha256(state),
      userId: user.id,
      redirectPath: '/settings/notion-sync',
      expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString(),
    });
    const query = new URLSearchParams({
      owner: 'user',
      client_id: this.config.notionOAuthClientId!,
      redirect_uri: this.config.notionOAuthCallbackUrl,
      response_type: 'code',
      state,
    });
    return {
      authorizationUrl: `https://api.notion.com/v1/oauth/authorize?${query.toString()}`,
    };
  }

  async callback(code: string | undefined, state: string | undefined) {
    if (!code?.trim() || !state?.trim()) {
      throw new BadRequestException('NOTION_OAUTH_CALLBACK_INVALID');
    }
    const pending = await this.data.consumeOAuthState(sha256(state));
    if (!pending) throw new UnauthorizedException('NOTION_OAUTH_STATE_INVALID');
    const token = await this.notion.exchangeCode(code);
    const key = this.config.notionCredentialsEncryptionKey;
    await this.data.saveConnection({
      userId: pending.userId,
      workspaceId: token.workspaceId,
      workspaceName: token.workspaceName,
      workspaceIcon: token.workspaceIcon,
      owner: token.owner,
      access: encryptNotionCredential(
        token.accessToken,
        key,
        credentialContext(pending.userId, 'access'),
      ),
      refresh: token.refreshToken
        ? encryptNotionCredential(
            token.refreshToken,
            key,
            credentialContext(pending.userId, 'refresh'),
          )
        : null,
      accessTokenExpiresAt: expiresAt(token.accessTokenExpiresIn),
    });
    return pending.redirectPath;
  }

  async disconnect(request: Request) {
    const user = await this.auth.requireAuthor(request);
    await this.data.deleteConnection(user.id);
    return { disconnected: true };
  }

  async getAccessToken(userId: string): Promise<string> {
    const row = await this.data.getConnection(userId);
    if (!row) throw new UnauthorizedException('NOTION_CONNECTION_REQUIRED');
    const key = this.config.notionCredentialsEncryptionKey;
    const accessToken = decryptNotionCredential(
      {
        ciphertext: row.access_token_ciphertext,
        nonce: row.access_token_nonce,
        authTag: row.access_token_auth_tag,
        keyVersion: row.key_version,
      },
      key,
      credentialContext(userId, 'access'),
    );
    if (
      !row.access_token_expires_at ||
      Date.parse(row.access_token_expires_at) > Date.now() + 30_000
    ) {
      return accessToken;
    }
    if (
      !row.refresh_token_ciphertext ||
      !row.refresh_token_nonce ||
      !row.refresh_token_auth_tag
    ) {
      throw new UnauthorizedException('NOTION_CONNECTION_EXPIRED');
    }
    const refreshToken = decryptNotionCredential(
      {
        ciphertext: row.refresh_token_ciphertext,
        nonce: row.refresh_token_nonce,
        authTag: row.refresh_token_auth_tag,
        keyVersion: row.key_version,
      },
      key,
      credentialContext(userId, 'refresh'),
    );
    const refreshed = await this.notion.refreshAccessToken(refreshToken);
    const rotatedRefreshToken = refreshed.refreshToken ?? refreshToken;
    await this.data.saveConnection({
      userId,
      workspaceId: row.notion_workspace_id,
      workspaceName: row.notion_workspace_name,
      workspaceIcon: row.notion_workspace_icon,
      owner: row.notion_owner_json,
      access: encryptNotionCredential(
        refreshed.accessToken,
        key,
        credentialContext(userId, 'access'),
      ),
      refresh: encryptNotionCredential(
        rotatedRefreshToken,
        key,
        credentialContext(userId, 'refresh'),
      ),
      accessTokenExpiresAt: expiresAt(refreshed.accessTokenExpiresIn),
    });
    return refreshed.accessToken;
  }

  private isConfigured(): boolean {
    return Boolean(
      this.config.notionOAuthClientId &&
      this.config.notionOAuthClientSecret &&
      this.config.notionCredentialsEncryptionKey,
    );
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function expiresAt(seconds: number | null): string | null {
  return seconds ? new Date(Date.now() + seconds * 1000).toISOString() : null;
}

function credentialContext(
  userId: string,
  purpose: 'access' | 'refresh',
): string {
  return `notion:${userId}:${purpose}`;
}
