import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { ReviewAuthorAccessDto } from '@server/root/modules/admin/dto/review-author-access.dto';
import type { UpdateUserRoleDto } from '@server/root/modules/admin/dto/update-user-role.dto';
import type { CreateTestUserDto } from '@server/root/modules/admin/dto/create-test-user.dto';

type AuthorAccessRequestRow = {
  id: string;
  user_id: string;
  requested_role: 'editor';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requested_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
};

/** Short, single-line cause for admin-facing errors (never includes secrets we pass in). */
function failureReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, ' ').slice(0, 300);
}

@Injectable()
export class AdminUserAccessService {
  private readonly logger = new Logger(AdminUserAccessService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async createTestUser(request: Request, dto: CreateTestUserDto) {
    const actor = await this.auth.requireAdmin(request);
    const username = dto.username.trim().toLowerCase();
    let existing: { id: string } | null;
    try {
      existing = await this.authRepository.findUserByUsername(username);
    } catch {
      throw new ServiceUnavailableException('Username lookup unavailable');
    }
    if (existing) throw new ConflictException('Username unavailable');

    const client = this.supabase.createServiceRoleClient();
    const { data: created, error: createError } =
      await client.auth.admin.createUser({
        email: `qa-${randomUUID()}@novelos.invalid`,
        password: dto.password,
        email_confirm: true,
        user_metadata: {
          username,
          display_name: dto.displayName?.trim() || null,
          registration_site: 'novelos',
        },
      });
    if (createError || !created.user) {
      // The client only sees a generic message; keep the real cause in the log
      // (never the password) so an operator can diagnose Supabase Auth failures.
      const reason = failureReason(
        createError ?? new Error('no user returned'),
      );
      this.logger.error(
        `Supabase Auth createUser failed for test account "${username}": ${reason} ` +
          `(status=${createError?.status ?? 'n/a'}, code=${(createError as { code?: string } | null)?.code ?? 'n/a'})`,
      );
      // Admin-only endpoint: return the real cause so the operator can act on it.
      throw new BadRequestException({
        code: 'TEST_ACCOUNT_AUTH_CREATE_FAILED',
        message: 'Could not create test account in Supabase Auth',
        details: {
          reason,
          status: createError?.status ?? null,
          authCode: (createError as { code?: string } | null)?.code ?? null,
        },
      });
    }

    const userId = created.user.id;
    try {
      await this.authRepository.bootstrapAppUser(
        userId,
        created.user.email ?? null,
        'novelos',
      );
      const user = await this.authRepository.configureTestAccount(
        userId,
        username,
        dto.displayName?.trim() || null,
      );
      await this.authRepository.recordAuditLog(
        actor.id,
        'admin.test_user.create',
        'app_user',
        userId,
        { username },
      );
      if (!user) throw new BadRequestException('Could not create test account');
      return { id: user.id, username: user.username, role: user.role };
    } catch (error) {
      try {
        await this.authRepository.deleteAppUser(userId);
      } catch {
        // Preserve the original failure; an orphan profile is safer than hiding
        // the failed Auth operation and can be reconciled by the provisioning audit.
      }
      await client.auth.admin.deleteUser(userId);
      if (error instanceof HttpException) throw error;
      const reason = failureReason(error);
      this.logger.error(
        `Test account profile setup failed for "${username}": ${reason}`,
      );
      throw new BadRequestException({
        code: 'TEST_ACCOUNT_PROFILE_FAILED',
        message: 'Could not set up the test account profile',
        details: { reason },
      });
    }
  }

  async listAuthorRequests(request: Request) {
    await this.auth.requireAdmin(request);
    let rows: AuthorAccessRequestRow[];
    try {
      rows = await this.authRepository.listAuthorAccessRequests(200);
    } catch {
      throw new ServiceUnavailableException(
        'Author access requests unavailable',
      );
    }
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      requestedRole: row.requested_role,
      status: row.status,
      requestedAt: row.requested_at,
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
      reviewNote: row.review_note,
    }));
  }

  async updateRole(request: Request, userId: string, dto: UpdateUserRoleDto) {
    const actor = await this.auth.requireAdmin(request);
    if (actor.id === userId) {
      throw new ForbiddenException('Admins cannot change their own role');
    }

    if (dto.role === 'reader') {
      try {
        await this.authRepository.revokePublisherCredentialsForUser(
          userId,
          new Date().toISOString(),
        );
      } catch {
        throw new BadRequestException(
          'Could not revoke GPT Publisher credentials',
        );
      }
    }

    let data: {
      id: string;
      email: string | null;
      display_name: string | null;
      registration_site: string | null;
      role: string;
      status: string;
      updated_at: string;
    } | null;
    try {
      data = await this.authRepository.updateUserRole(
        userId,
        dto.role,
        actor.id,
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'User was not found') {
        throw new NotFoundException('User was not found');
      }
      throw new ServiceUnavailableException('Could not update user role');
    }
    if (!data) throw new NotFoundException('User was not found');

    // In SelfHosted mode AuthRepository.updateUserRole writes the audit row in the
    // same PostgreSQL transaction as the role change; never dual-write it to
    // the legacy Supabase business database.
    return data;
  }

  async reviewAuthorRequest(
    request: Request,
    requestId: string,
    dto: ReviewAuthorAccessDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    try {
      return await this.authRepository.reviewAuthorAccessRequest(
        requestId,
        actor.id,
        dto.decision,
        dto.note?.trim() || null,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'ADMIN_REQUIRED') {
        throw new ForbiddenException('Admin role required');
      }
      if (
        message === 'AUTHOR_ACCESS_REQUEST_NOT_PENDING' ||
        message === 'ACTIVE_USER_REQUIRED'
      ) {
        throw new ConflictException(message);
      }
      throw new ServiceUnavailableException(
        'Could not review author access request',
      );
    }
  }
}
