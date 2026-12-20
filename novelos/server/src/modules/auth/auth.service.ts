import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { getAccessTokenFromRequest } from '@server/root/common/supabase/request-token.util';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import type { AuthLoginEvent } from '@server/root/modules/auth/types/AuthLoginEvent.type';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import type { ForgotPasswordDto } from '@server/root/modules/auth/dto/forgot-password.dto';
import type { ResetPasswordDto } from '@server/root/modules/auth/dto/reset-password.dto';
import type { RefreshSessionDto } from '@server/root/modules/auth/dto/refresh-session.dto';
import type { SignInDto } from '@server/root/modules/auth/dto/sign-in.dto';
import type { SignUpDto } from '@server/root/modules/auth/dto/sign-up.dto';
import type { UpdateProfileDto } from '@server/root/modules/auth/dto/update-profile.dto';
import { canAccessStudio } from '@server/root/modules/auth/project-access.util';
import { sessionFingerprint } from '@server/root/modules/auth/auth-session-revocation.util';
import {
  REGISTRATION_SITE_HEADER,
  resolveRegistrationSite,
} from '@server/root/modules/auth/registration-site.util';

type AppUserRow = {
  id: string;
  email: string | null;
  role: AuthUser['role'] | null;
  status: AuthUser['status'] | null;
  display_name: string | null;
  avatar_url: string | null;
  registration_site: string | null;
  username: string | null;
  is_test_account: boolean;
  vietnamese_author_conversation_enabled: boolean | null;
};

type ProfileImageUpload = {
  buffer: Buffer;
  mimetype: string;
  size: number;
};

const PROFILE_IMAGE_BUCKET = 'profile-images';
const PROFILE_IMAGE_MAX_BYTES = 2_097_152;
const PROFILE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class AuthService {
  private readonly requestUsers = new WeakMap<Request, Promise<AuthUser>>();

  constructor(
    private readonly config: AppConfigService,
    private readonly supabase: SupabaseService,
    @Optional() private readonly authRepository?: AuthRepository,
  ) {}

  private requireAuthRepository(): AuthRepository {
    if (!this.authRepository) {
      throw new ServiceUnavailableException(
        'SelfHosted Auth repository is unavailable',
      );
    }
    return this.authRepository;
  }

  // Production NovelOS authenticates with Google. Test users are admin-provisioned.
  signUp(_dto: SignUpDto, _request: Request) {
    void _dto;
    void _request;
    return Promise.reject(new ForbiddenException('GOOGLE_SIGN_IN_ONLY'));
  }

  async signIn(dto: SignInDto, request: Request) {
    const identifier = (dto.identifier ?? dto.email)?.trim().toLowerCase();
    if (!identifier || Boolean(dto.identifier) === Boolean(dto.email)) {
      throw new BadRequestException('Provide one email or username');
    }
    await this.consumeLoginLimit(request, identifier);
    // A password is accepted only for an administrator-provisioned test account,
    // never for an ordinary Google user even if Supabase has a password on file.
    const column = identifier.includes('@') ? 'email' : 'username';
    let reviewer: { id: string; email: string | null } | null;
    try {
      reviewer = await this.requireAuthRepository().findTestAccount(
        identifier,
        column,
      );
    } catch {
      throw new ServiceUnavailableException('Login lookup unavailable');
    }
    if (!reviewer?.email)
      throw new UnauthorizedException('Invalid credentials');
    const { data, error } = await this.supabase
      .createAnonClient()
      .auth.signInWithPassword({
        email: reviewer.email,
        password: dto.password,
      });
    if (error || !data.user || !data.session || !data.user.email_confirmed_at) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const user = await this.findAppUser(
      data.user.id,
      data.user.email ?? null,
      true,
      request,
    );
    if (user.id !== reviewer.id)
      throw new UnauthorizedException('Invalid credentials');
    await this.recordLoginEvent(user.id, request);
    return data;
  }

  async signInStudio(dto: SignInDto, request: Request) {
    const data = await this.signIn(dto, request);
    if (data.user) {
      const user = await this.findAppUser(
        data.user.id,
        data.user.email ?? null,
        Boolean(data.user.email_confirmed_at),
        request,
      );
      this.assertStudioAccess(user);
    }
    return data;
  }

  async refreshSession(dto: RefreshSessionDto) {
    const client = this.supabase.createAnonClient();
    const { data, error } = await client.auth.refreshSession({
      refresh_token: dto.refreshToken,
    });
    if (error) throw new UnauthorizedException(error.message);
    if (data.user) {
      await this.findAppUser(
        data.user.id,
        data.user.email ?? null,
        Boolean(data.user.email_confirmed_at),
      );
    }
    return data;
  }

  // Reviewer test identities have non-deliverable email addresses; only admins rotate credentials.
  forgotPassword(_dto: ForgotPasswordDto, _request?: Request) {
    void _dto;
    void _request;
    return Promise.reject(new ForbiddenException('GOOGLE_SIGN_IN_ONLY'));
  }

  private async consumeLoginLimit(
    request: Request,
    identifier: string,
  ): Promise<void> {
    await this.consumeRateLimit(request, `login:${identifier}`, 30, 8);
  }

  async consumeAuthActionLimit(
    request: Request,
    action: 'register' | 'forgot',
    email: string,
  ): Promise<void> {
    await this.consumeRateLimit(
      request,
      `${action}:${email.trim().toLowerCase()}`,
      120,
      5,
    );
  }

  private async consumeRateLimit(
    request: Request,
    accountKey: string,
    ipLimit: number,
    accountLimit: number,
  ): Promise<void> {
    const keys = [
      {
        value: `ip:${accountKey.split(':')[0]}:${request.ip ?? request.socket?.remoteAddress ?? 'unknown'}`,
        limit: ipLimit,
      },
      { value: `account:${accountKey}`, limit: accountLimit },
    ];
    for (const key of keys) {
      const keyHash = createHash('sha256').update(key.value).digest('hex');
      let allowed = false;
      try {
        allowed = await this.requireAuthRepository().consumeLoginAttempt(
          keyHash,
          key.limit,
          900,
        );
      } catch {
        throw new ServiceUnavailableException('Login limit unavailable');
      }
      if (!allowed) throw new HttpException('Too many login attempts', 429);
    }
  }

  async resetPassword(request: Request, dto: ResetPasswordDto) {
    const token = this.getRequestToken(request);
    const client = this.supabase.createClientWithToken(token);
    const { error } = await client.auth.updateUser({ password: dto.password });
    if (error) throw new UnauthorizedException(error.message);
    return { ok: true };
  }

  async signOut(request: Request) {
    const token = this.getRequestToken(request);
    const client = this.supabase.createServiceRoleClient();
    // Deny the API session first. If Auth Cloud is temporarily unavailable,
    // the session remains unusable by this API while refresh-token cleanup retries.
    try {
      await this.requireAuthRepository().revokeSession(
        sessionFingerprint(token),
      );
    } catch {
      throw new ServiceUnavailableException('Access session revocation failed');
    }
    const { error } = await client.auth.admin.signOut(token, 'local');
    if (error) throw new ServiceUnavailableException(error.message);

    this.requestUsers.delete(request);
    return { ok: true };
  }

  async updateProfile(request: Request, dto: UpdateProfileDto) {
    const user = await this.requireUser(request);
    const updates = {
      displayName: dto.displayName ?? user.displayName,
      avatarUrl: dto.avatarUrl ?? user.avatarUrl,
      conversationPreference: dto.vietnameseAuthorConversationEnabled ?? null,
    };
    try {
      const updated = await this.requireAuthRepository().updateProfile(
        user.id,
        updates,
      );
      if (!updated) throw new Error('Profile not found');
    } catch {
      throw new ServiceUnavailableException('Could not update user profile');
    }
    this.requestUsers.delete(request);
    return this.requireUser(request);
  }

  // Reviewer login aliases are controlled by administrators only.
  updateUsername(_request: Request, _username: string): Promise<AuthUser> {
    void _request;
    void _username;
    return Promise.reject(
      new ForbiddenException('REVIEWER_USERNAME_ADMIN_MANAGED'),
    );
  }

  async setAuthorConversationPreference(userId: string, enabled: boolean) {
    try {
      const updated =
        await this.requireAuthRepository().setAuthorConversationPreference(
          userId,
          enabled,
        );
      if (!updated) throw new Error('User profile not found');
    } catch {
      throw new ServiceUnavailableException(
        'Could not update author conversation preference',
      );
    }
    return { vietnameseAuthorConversationEnabled: enabled };
  }

  async uploadProfileImage(
    request: Request,
    file: ProfileImageUpload | undefined,
  ): Promise<AuthUser> {
    if (!file) throw new BadRequestException('PROFILE_IMAGE_REQUIRED');
    if (!PROFILE_IMAGE_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException('PROFILE_IMAGE_TYPE_UNSUPPORTED');
    }
    if (file.size <= 0 || file.size > PROFILE_IMAGE_MAX_BYTES) {
      throw new BadRequestException('PROFILE_IMAGE_TOO_LARGE');
    }

    const user = await this.requireUser(request);
    const serviceClient = this.supabase.createServiceRoleClient();
    const objectPath = `${user.id}/profile`;
    const { error: uploadError } = await serviceClient.storage
      .from(PROFILE_IMAGE_BUCKET)
      .upload(objectPath, file.buffer, {
        cacheControl: '3600',
        contentType: file.mimetype,
        upsert: true,
      });
    if (uploadError) {
      throw new ServiceUnavailableException(uploadError.message);
    }

    const { data } = serviceClient.storage
      .from(PROFILE_IMAGE_BUCKET)
      .getPublicUrl(objectPath);
    const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
    try {
      const updated = await this.requireAuthRepository().updateAvatar(
        user.id,
        avatarUrl,
      );
      if (!updated) throw new Error('User profile not found');
    } catch {
      throw new ServiceUnavailableException(
        'Could not update profile image metadata',
      );
    }

    this.requestUsers.delete(request);
    return this.requireUser(request);
  }

  async requestAuthorAccess(request: Request) {
    const user = await this.requireUser(request);
    if (canAccessStudio(user)) return { status: 'ALREADY_AUTHORIZED' as const };

    try {
      await this.requireAuthRepository().requestAuthorAccess(user.id);
    } catch {
      throw new ServiceUnavailableException(
        'Could not create the author access request',
      );
    }
    return { status: 'PENDING' as const };
  }

  async listLoginHistory(request: Request): Promise<AuthLoginEvent[]> {
    const user = await this.requireUser(request);
    try {
      const rows = await this.requireAuthRepository().listLoginHistory(user.id);
      return rows.map((row) => ({
        id: row.id,
        ipAddress: row.ip_address,
        userAgent: row.user_agent,
        createdAt: row.created_at,
      }));
    } catch {
      throw new ServiceUnavailableException('Login history unavailable');
    }
  }

  async requireAdmin(request: Request): Promise<AuthUser> {
    const user = await this.requireUser(request);
    if (user.role !== 'admin') {
      throw new ForbiddenException('Admin role required');
    }
    return user;
  }

  async requireAuthor(request: Request): Promise<AuthUser> {
    const user = await this.requireUser(request);
    if (user.role !== 'editor' && user.role !== 'admin') {
      throw new ForbiddenException('Author role required');
    }
    return user;
  }

  async requireUser(request: Request): Promise<AuthUser> {
    const cached = this.requestUsers.get(request);
    if (cached) return cached;

    const pending = this.resolveRequestUser(request);
    this.requestUsers.set(request, pending);
    try {
      return await pending;
    } catch (error) {
      this.requestUsers.delete(request);
      throw error;
    }
  }

  private async resolveRequestUser(request: Request): Promise<AuthUser> {
    const token = this.getRequestToken(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) throw new UnauthorizedException('Invalid session');
    let revoked: boolean;
    try {
      revoked = await this.requireAuthRepository().isSessionRevoked(
        sessionFingerprint(token),
      );
    } catch {
      throw new ServiceUnavailableException('Session check unavailable');
    }
    if (revoked) throw new UnauthorizedException('Session signed out');
    return this.findAppUser(
      data.user.id,
      data.user.email ?? null,
      Boolean(data.user.email_confirmed_at),
      request,
    );
  }

  async requireStudioUser(request: Request): Promise<AuthUser> {
    const user = await this.requireUser(request);
    this.assertStudioAccess(user);
    return user;
  }

  async getUserById(
    id: string,
    email: string | null = null,
  ): Promise<AuthUser> {
    return this.findAppUser(id, email, false);
  }

  async maybeUser(request: Request): Promise<AuthUser | null> {
    try {
      return await this.requireUser(request);
    } catch {
      return null;
    }
  }

  private getRequestToken(request: Request): string {
    const token = getAccessTokenFromRequest(request, this.config.supabaseUrl);
    if (!token) throw new UnauthorizedException('Missing access token');
    return token;
  }

  private async recordLoginEvent(userId: string, request: Request) {
    try {
      await this.requireAuthRepository().recordLoginEvent(
        userId,
        this.getClientIp(request),
        this.getHeaderValue(request, 'user-agent'),
      );
    } catch {
      throw new ServiceUnavailableException('Could not record login event');
    }
    return;
  }

  private assertStudioAccess(user: AuthUser): void {
    if (canAccessStudio(user)) return;
    throw new ForbiddenException({
      code: 'STUDIO_AUTHOR_ACCESS_REQUIRED',
      message: 'NovelOS Studio requires editor or admin access',
      details: { requestedRole: 'editor' },
    });
  }

  private getClientIp(request: Request) {
    return request.ip ?? request.socket.remoteAddress ?? null;
  }

  private getHeaderValue(request: Request, name: string) {
    const value = request.headers[name.toLowerCase()];
    if (Array.isArray(value)) return value[0] ?? null;
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  /** `authUserId` is the Supabase Auth UUID; the returned `id` is the app user id. */
  private async findAppUser(
    authUserId: string,
    email: string | null,
    emailVerified: boolean,
    request?: Request,
  ): Promise<AuthUser> {
    const repository = this.requireAuthRepository();
    let data: AppUserRow | null;
    try {
      const registrationSite = request
        ? resolveRegistrationSite(request.headers[REGISTRATION_SITE_HEADER])
        : 'unknown';
      data = await repository.resolveAppUserForAuth(
        authUserId,
        email,
        emailVerified,
        registrationSite,
      );
      if (
        data.registration_site === 'unknown' &&
        registrationSite !== 'unknown'
      ) {
        data.registration_site =
          (await repository.updateRegistrationSiteIfUnknown(
            data.id,
            registrationSite,
          )) ?? data.registration_site;
      }
    } catch {
      throw new ServiceUnavailableException('User profile unavailable');
    }
    if (!data) throw new UnauthorizedException('Could not create user profile');
    this.assertUserActive(data);
    return {
      id: data.id,
      email: data.is_test_account ? null : data.email,
      username: data.username,
      role: data.role ?? 'reader',
      status: data.status ?? 'active',
      displayName: data.display_name,
      avatarUrl: data.avatar_url,
      vietnameseAuthorConversationEnabled:
        data.vietnamese_author_conversation_enabled,
    };
  }

  private assertUserActive(user: AppUserRow) {
    if (user.status === 'locked') {
      throw new UnauthorizedException('Account is locked');
    }
    if (user.status === 'disabled') {
      throw new UnauthorizedException('Account is disabled');
    }
  }
}
