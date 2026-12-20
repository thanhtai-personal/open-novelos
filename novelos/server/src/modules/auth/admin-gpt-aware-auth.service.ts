import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { getAdminGptUser } from '@server/root/modules/auth/admin-gpt-request';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

@Injectable()
export class AdminGptAwareAuthService extends AuthService {
  constructor(
    config: AppConfigService,
    supabase: SupabaseService,
    authRepository: AuthRepository,
  ) {
    super(config, supabase, authRepository);
  }

  override requireUser(request: Request): Promise<AuthUser> {
    const adminGptUser = getAdminGptUser(request);
    return adminGptUser
      ? Promise.resolve(adminGptUser)
      : super.requireUser(request);
  }
}
