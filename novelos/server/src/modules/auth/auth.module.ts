import { Module } from '@nestjs/common';
import { AdminGptApiKeyController } from '@server/root/modules/auth/admin-gpt-api-key.controller';
import { AdminGptApiKeyService } from '@server/root/modules/auth/admin-gpt-api-key.service';
import { AdminGptAwareAuthService } from '@server/root/modules/auth/admin-gpt-aware-auth.service';
import { AuthController } from '@server/root/modules/auth/auth.controller';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { OAuthAuthorizationService } from '@server/root/modules/auth/oauth-authorization.service';

@Module({
  controllers: [AuthController, AdminGptApiKeyController],
  providers: [
    AdminGptApiKeyService,
    AuthRepository,
    { provide: AuthService, useClass: AdminGptAwareAuthService },
    OAuthAuthorizationService,
  ],
  exports: [AdminGptApiKeyService, AuthService, AuthRepository],
})
export class AuthModule {}
