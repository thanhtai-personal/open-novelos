import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

const PREFIX = 'novelos_admin_gpt_';
type Row = {
  id: string;
  user_id: string;
  label: string | null;
  token_prefix: string;
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
};

@Injectable()
export class AdminGptApiKeyService {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async authenticate(token: string): Promise<AuthUser | null> {
    if (!token.startsWith(PREFIX)) return null;
    const now = new Date().toISOString();
    const tokenHash = this.hash(token);
    let data: { id: string; user_id: string } | null = null;
    try {
      data = await this.authRepository.authenticateAdminGptApiKey(
        tokenHash,
        now,
      );
    } catch {
      throw new ServiceUnavailableException(
        'Admin GPT API key storage unavailable',
      );
    }
    if (!data) throw new UnauthorizedException('Invalid admin GPT API key');
    let user: {
      id: string;
      email: string | null;
      role: AuthUser['role'] | null;
      status: AuthUser['status'] | null;
      display_name: string | null;
      avatar_url: string | null;
    } | null;
    try {
      const profile = await this.authRepository.findAppUser(data.user_id);
      user = profile
        ? {
            id: profile.id,
            email: profile.email,
            role: profile.role,
            status: profile.status,
            display_name: profile.display_name,
            avatar_url: profile.avatar_url,
          }
        : null;
    } catch {
      throw new ServiceUnavailableException(
        'Admin GPT API key owner lookup unavailable',
      );
    }
    if (!user || user.role !== 'admin' || user.status !== 'active')
      throw new UnauthorizedException(
        'Admin GPT API key owner is not an active admin',
      );
    return {
      id: user.id,
      email: user.email,
      role: 'admin',
      status: user.status,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
    };
  }

  async list(userId: string) {
    let rows: Row[];
    try {
      rows = await this.authRepository.listAdminGptApiKeys(userId);
    } catch {
      throw new BadRequestException('Could not load admin GPT API keys');
    }
    return rows.map((row) => this.view(row));
  }

  async create(
    user: AuthUser,
    label: string | undefined,
    expiresInDays: number,
  ) {
    if (
      !Number.isInteger(expiresInDays) ||
      expiresInDays < 1 ||
      expiresInDays > 90
    )
      throw new BadRequestException('expiresInDays must be from 1 to 90');
    const rawToken = `${PREFIX}${randomBytes(40).toString('base64url')}`;
    const expiresAt = new Date(
      Date.now() + expiresInDays * 86_400_000,
    ).toISOString();
    let data: Row | null = null;
    try {
      data = await this.authRepository.createAdminGptApiKey({
        userId: user.id,
        label: label?.trim() || null,
        tokenHash: this.hash(rawToken),
        tokenPrefix: `${rawToken.slice(0, 30)}…`,
        expiresAt,
      });
    } catch {
      throw new BadRequestException('Could not create admin GPT API key');
    }
    return { ...this.view(data), apiKey: rawToken };
  }

  async revoke(userId: string, id: string) {
    const revokedAt = new Date().toISOString();
    let data: Row | null = null;
    try {
      data = await this.authRepository.revokeAdminGptApiKey(
        userId,
        id,
        revokedAt,
      );
    } catch {
      throw new NotFoundException(
        'Admin GPT API key not found or already revoked',
      );
    }
    if (!data)
      throw new NotFoundException(
        'Admin GPT API key not found or already revoked',
      );
    return this.view(data);
  }

  private view(row: Row) {
    return {
      id: row.id,
      label: row.label,
      tokenPrefix: row.token_prefix,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at,
      lastUsedAt: row.last_used_at,
      createdAt: row.created_at,
      status: row.revoked_at
        ? 'revoked'
        : new Date(row.expires_at).getTime() <= Date.now()
          ? 'expired'
          : 'active',
    };
  }
  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }
}
