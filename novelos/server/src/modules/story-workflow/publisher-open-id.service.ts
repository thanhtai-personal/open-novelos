import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';

export type PublisherOpenIdPrincipal = {
  credentialId: string;
  openId: string;
  projectId: string;
  userId: string;
};

@Injectable()
export class PublisherOpenIdService {
  constructor(
    private readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async authenticate(rawToken: string): Promise<PublisherOpenIdPrincipal> {
    const token = rawToken.trim();
    if (!token) throw invalidToken();

    const usedAt = new Date().toISOString();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    let data: {
      id: string;
      user_id: string;
      project_id: string;
      open_id: string;
    } | null;
    try {
      data = await this.authRepository.authenticatePublisherCredential(
        tokenHash,
        usedAt,
      );
    } catch {
      throw new ServiceUnavailableException({
        code: 'PUBLISHER_OPEN_ID_STORAGE_UNAVAILABLE',
        message: 'Open ID credential storage is unavailable',
        details: {},
      });
    }
    if (!data) throw invalidToken();
    return {
      credentialId: data.id,
      openId: data.open_id,
      projectId: data.project_id,
      userId: data.user_id,
    };
  }
}

function invalidToken() {
  return new UnauthorizedException({
    code: 'UNAUTHORIZED',
    message: 'GPT Open ID token is invalid, expired, or revoked',
    details: {},
  });
}
