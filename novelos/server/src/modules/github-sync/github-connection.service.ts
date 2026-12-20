import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { GithubApiClientService } from '@server/root/modules/github-sync/github-api-client.service';
import {
  decryptGithubCredential,
  encryptGithubCredential,
} from '@server/root/modules/github-sync/github-credential-crypto.util';
import { GithubSyncDataAccess } from '@server/root/modules/github-sync/github-sync.data-access';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class GithubConnectionService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly data: GithubSyncDataAccess,
    private readonly github: GithubApiClientService,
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
      githubLogin: row?.github_login ?? null,
      scopes: row?.scopes ?? [],
      connectedAt: row?.updated_at ?? null,
    };
  }

  async start(request: Request) {
    const user = await this.auth.requireAuthor(request);
    if (!this.isConfigured()) {
      throw new BadRequestException('GITHUB_OAUTH_NOT_CONFIGURED');
    }
    const state = randomBytes(32).toString('base64url');
    await this.data.createOAuthState({
      stateHash: sha256(state),
      userId: user.id,
      redirectPath: '/settings/github-mcp',
      expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString(),
    });
    const query = new URLSearchParams({
      client_id: this.config.githubOAuthClientId!,
      redirect_uri: this.config.githubOAuthCallbackUrl,
      state,
    });
    if (this.config.githubOAuthScopes) {
      query.set('scope', this.config.githubOAuthScopes);
    }
    return {
      authorizationUrl: `https://github.com/login/oauth/authorize?${query}`,
    };
  }

  async callback(code: string | undefined, state: string | undefined) {
    if (!code?.trim() || !state?.trim()) {
      throw new BadRequestException('GITHUB_OAUTH_CALLBACK_INVALID');
    }
    const pending = await this.data.consumeOAuthState(sha256(state));
    if (!pending) throw new UnauthorizedException('GITHUB_OAUTH_STATE_INVALID');
    const token = await this.github.exchangeCode(code);
    const identity = await this.github.getUser(token.accessToken);
    const key = this.config.githubCredentialsEncryptionKey;
    await this.data.saveConnection({
      userId: pending.userId,
      githubUserId: identity.id,
      githubLogin: identity.login,
      access: encryptGithubCredential(
        token.accessToken,
        key,
        credentialContext(pending.userId, 'access'),
      ),
      refresh: token.refreshToken
        ? encryptGithubCredential(
            token.refreshToken,
            key,
            credentialContext(pending.userId, 'refresh'),
          )
        : null,
      accessTokenExpiresAt: expiresAt(token.accessTokenExpiresIn),
      refreshTokenExpiresAt: expiresAt(token.refreshTokenExpiresIn),
      scopes: token.scopes,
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
    if (!row) throw new UnauthorizedException('GITHUB_CONNECTION_REQUIRED');
    const key = this.config.githubCredentialsEncryptionKey;
    const accessToken = decryptGithubCredential(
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
      !row.refresh_token_auth_tag ||
      (row.refresh_token_expires_at &&
        Date.parse(row.refresh_token_expires_at) <= Date.now())
    ) {
      throw new UnauthorizedException('GITHUB_CONNECTION_EXPIRED');
    }
    const refreshToken = decryptGithubCredential(
      {
        ciphertext: row.refresh_token_ciphertext,
        nonce: row.refresh_token_nonce,
        authTag: row.refresh_token_auth_tag,
        keyVersion: row.key_version,
      },
      key,
      credentialContext(userId, 'refresh'),
    );
    const refreshed = await this.github.refreshAccessToken(refreshToken);
    const rotatedRefreshToken = refreshed.refreshToken ?? refreshToken;
    await this.data.saveConnection({
      userId,
      githubUserId: row.github_user_id,
      githubLogin: row.github_login,
      access: encryptGithubCredential(
        refreshed.accessToken,
        key,
        credentialContext(userId, 'access'),
      ),
      refresh: encryptGithubCredential(
        rotatedRefreshToken,
        key,
        credentialContext(userId, 'refresh'),
      ),
      accessTokenExpiresAt: expiresAt(refreshed.accessTokenExpiresIn),
      refreshTokenExpiresAt:
        expiresAt(refreshed.refreshTokenExpiresIn) ??
        row.refresh_token_expires_at,
      scopes: refreshed.scopes.length ? refreshed.scopes : row.scopes,
    });
    return refreshed.accessToken;
  }

  private isConfigured(): boolean {
    return Boolean(
      this.config.githubOAuthClientId &&
      this.config.githubOAuthClientSecret &&
      this.config.githubCredentialsEncryptionKey,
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
  return `github:${userId}:${purpose}`;
}
