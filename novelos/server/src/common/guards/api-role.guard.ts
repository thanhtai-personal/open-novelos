import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  ADMIN_GPT_HARD_DELETE_METADATA,
  ADMIN_GPT_PROTECTED_INTERNALS_METADATA,
} from '@server/root/common/decorators/admin-gpt-access.decorator';
import {
  API_PUBLIC_METADATA,
  API_ROLES_METADATA,
  type ApiRole,
} from '@server/root/common/decorators/api-access.decorator';
import {
  getAccessTokenFromRequest,
  getOAuthClientIdFromAccessToken,
} from '@server/root/common/supabase/request-token.util';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AdminGptApiKeyService } from '@server/root/modules/auth/admin-gpt-api-key.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import {
  isAdminGptRequest,
  markAdminGptRequest,
} from '@server/root/modules/auth/admin-gpt-request';

@Injectable()
export class ApiRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly adminGptKeys: AdminGptApiKeyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      API_PUBLIC_METADATA,
      targets,
    );
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const token = getAccessTokenFromRequest(request, this.config.supabaseUrl);
    if (token && getOAuthClientIdFromAccessToken(token)) {
      throw new ForbiddenException({
        code: 'OAUTH_CLIENT_TOKEN_MCP_ONLY',
        message: 'Third-party OAuth tokens may only access the NovelOS MCP API',
        details: {},
      });
    }
    if (token?.startsWith('novelos_admin_gpt_')) {
      const admin = await this.adminGptKeys.authenticate(token);
      if (!admin) throw new ForbiddenException('Invalid admin GPT API key');
      markAdminGptRequest(request, admin);
    }

    const user = await this.auth.requireUser(request);
    const roles = this.reflector.getAllAndOverride<ApiRole[]>(
      API_ROLES_METADATA,
      targets,
    );
    if (roles?.length && !hasApiRole(user.role, roles)) {
      throw new ForbiddenException({
        code: 'ROLE_REQUIRED',
        message: `Required role: ${roles.join(' or ')}`,
        details: { allowedRoles: roles },
      });
    }

    const protectedInternals = this.reflector.getAllAndOverride<boolean>(
      ADMIN_GPT_PROTECTED_INTERNALS_METADATA,
      targets,
    );
    if (protectedInternals && isAdminGptRequest(request)) {
      throw new ForbiddenException({
        code: 'ADMIN_GPT_PROTECTED_INTERNALS_FORBIDDEN',
        message:
          'This resource is available only to a human administrator session.',
        details: {},
      });
    }

    const hardDelete = this.reflector.getAllAndOverride<boolean>(
      ADMIN_GPT_HARD_DELETE_METADATA,
      targets,
    );
    if (hardDelete && isAdminGptRequest(request)) {
      throw new ForbiddenException({
        code: 'ADMIN_GPT_HARD_DELETE_FORBIDDEN',
        message: 'Admin GPT credentials cannot permanently delete resources',
      });
    }
    return true;
  }
}

function hasApiRole(userRole: ApiRole, allowedRoles: ApiRole[]): boolean {
  return (
    allowedRoles.includes(userRole) ||
    (userRole === 'admin' && allowedRoles.includes('editor'))
  );
}
