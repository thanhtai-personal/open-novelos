import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import {
  decryptAiCredential,
  encryptAiCredential,
} from '@server/root/modules/ai/ai-credentials-crypto.util';
import type { UpsertAiProjectCredentialDto } from '@server/root/modules/ai/dto/upsert-ai-project-credential.dto';

type AiProjectCredentialRow = {
  auth_tag: string;
  ciphertext: string;
  key_version: number;
  nonce: string;
  provider: 'openai' | 'anthropic';
};

export type AiCredentialProvider = AiProjectCredentialRow['provider'];

@Injectable()
export class AiProjectSettingsService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly supabase: SupabaseService,
    private readonly authRepository: AuthRepository,
  ) {}

  async getProjectCredentialStatus(request: Request, projectId: string) {
    await this.assertProjectAccess(request, projectId);
    try {
      const configuredProviders = new Set(
        await this.authRepository.listAiProjectCredentialProviders(projectId),
      );
      return {
        projectId,
        configured: {
          openai: configuredProviders.has('openai'),
          anthropic: configuredProviders.has('anthropic'),
        },
      };
    } catch {
      throw new BadRequestException('AI_CREDENTIAL_STATUS_FAILED');
    }
  }

  async upsertProjectCredential(
    request: Request,
    projectId: string,
    providerValue: string,
    dto: UpsertAiProjectCredentialDto,
  ) {
    const provider = requireAiCredentialProvider(providerValue);
    const { user } = await this.assertProjectAccess(request, projectId);
    const apiKey = dto.apiKey.trim();
    if (!apiKey) throw new BadRequestException('AI_CREDENTIAL_KEY_REQUIRED');

    let encrypted;
    try {
      encrypted = encryptAiCredential(
        apiKey,
        this.config.aiCredentialsEncryptionKey,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'AI_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED') {
        throw new ServiceUnavailableException(code);
      }
      throw new ServiceUnavailableException('AI_CREDENTIAL_ENCRYPTION_FAILED');
    }

    try {
      await this.authRepository.upsertAiProjectCredential({
        projectId,
        provider,
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        authTag: encrypted.authTag,
        keyVersion: encrypted.keyVersion,
        updatedByUserId: user.id,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      throw new BadRequestException('AI_CREDENTIAL_SAVE_FAILED');
    }
    return { projectId, provider, configured: true };
  }

  async deleteProjectCredential(
    request: Request,
    projectId: string,
    providerValue: string,
  ) {
    const provider = requireAiCredentialProvider(providerValue);
    await this.assertProjectAccess(request, projectId);
    try {
      await this.authRepository.deleteAiProjectCredential(projectId, provider);
    } catch {
      throw new BadRequestException('AI_CREDENTIAL_DELETE_FAILED');
    }
    return { projectId, provider, deleted: true };
  }

  async assertProjectAccess(request: Request, projectId: string) {
    const user = await this.auth.requireAuthor(request);
    try {
      const project = await this.authRepository.getProjectOwner(projectId);
      if (!project) throw new NotFoundException('Project not found');
      if (project.owner_user_id !== user.id) {
        throw new ForbiddenException('Project access denied');
      }
      return { user };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      )
        throw error;
      throw new BadRequestException(
        error instanceof Error ? error.message : 'PROJECT_ACCESS_CHECK_FAILED',
      );
    }
  }

  async getSavedProjectCredential(
    projectId: string,
    provider: AiCredentialProvider,
  ): Promise<string | undefined> {
    let data: AiProjectCredentialRow | null;
    try {
      data = await this.authRepository.getAiProjectCredential(
        projectId,
        provider,
      );
    } catch {
      throw new BadRequestException('AI_CREDENTIAL_READ_FAILED');
    }
    if (!data) return undefined;
    try {
      return decryptAiCredential(
        {
          ciphertext: data.ciphertext,
          nonce: data.nonce,
          authTag: data.auth_tag,
          keyVersion: data.key_version,
        },
        this.config.aiCredentialsEncryptionKey,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      throw new ServiceUnavailableException(
        code === 'AI_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED'
          ? code
          : code === 'AI_CREDENTIAL_KEY_VERSION_UNSUPPORTED'
            ? code
            : 'AI_CREDENTIAL_DECRYPT_FAILED',
      );
    }
  }
}

export function isAiCredentialProvider(
  value: string,
): value is AiCredentialProvider {
  return value === 'openai' || value === 'anthropic';
}

function requireAiCredentialProvider(value: string): AiCredentialProvider {
  if (!isAiCredentialProvider(value)) {
    throw new BadRequestException('AI_CREDENTIAL_PROVIDER_UNSUPPORTED');
  }
  return value;
}
