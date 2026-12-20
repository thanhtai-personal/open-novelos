import { BadRequestException } from '@nestjs/common';
import { AiProjectSettingsService } from '@server/root/modules/ai/ai-project-settings.service';
import {
  encryptAiCredential,
  decryptAiCredential,
} from '@server/root/modules/ai/ai-credentials-crypto.util';

jest.mock('@server/root/modules/ai/ai-credentials-crypto.util', () => ({
  encryptAiCredential: jest.fn(),
  decryptAiCredential: jest.fn(),
}));

describe('AiProjectSettingsService SelfHosted credential routing', () => {
  const request = {} as never;
  const project = {
    id: 'project-1',
    owner_user_id: 'owner-1',
    slug: 'story',
    name: 'Story',
  };
  const user = { id: 'owner-1', role: 'editor' };
  const encrypted = {
    ciphertext: 'ciphertext',
    nonce: 'nonce',
    authTag: 'tag',
    keyVersion: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (encryptAiCredential as jest.Mock).mockReturnValue(encrypted);
    (decryptAiCredential as jest.Mock).mockReturnValue('sk-provider-secret');
  });

  function createService(authRepository: Record<string, jest.Mock>) {
    const auth = { requireAuthor: jest.fn().mockResolvedValue(user) };
    const supabase = { createServiceRoleClient: jest.fn() };
    const config = {
      selfhostedProjectsEnabled: true,
      aiCredentialsEncryptionKey: 'test-encryption-key',
    };
    return {
      service: new AiProjectSettingsService(
        auth as never,
        config as never,
        supabase as never,
        authRepository as never,
      ),
      supabase,
    };
  }

  it('checks project ownership in SelfHosted and rejects a different owner', async () => {
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue(project),
    };
    const { service, supabase } = createService(authRepository);

    await expect(
      service.assertProjectAccess(request, 'project-1'),
    ).resolves.toEqual({ user });
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();

    const otherAuth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'other-user', role: 'editor' }),
    };
    const denied = new AiProjectSettingsService(
      otherAuth as never,
      { selfhostedProjectsEnabled: true } as never,
      supabase as never,
      authRepository as never,
    );
    await expect(
      denied.assertProjectAccess(request, 'project-1'),
    ).rejects.toThrow('Project access denied');
  });

  it('reads provider status from SelfHosted after checking project ownership', async () => {
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue(project),
      listAiProjectCredentialProviders: jest.fn().mockResolvedValue(['openai']),
    };
    const { service, supabase } = createService(authRepository);

    await expect(
      service.getProjectCredentialStatus(request, 'project-1'),
    ).resolves.toEqual({
      projectId: 'project-1',
      configured: { openai: true, anthropic: false },
    });
    expect(
      authRepository.listAiProjectCredentialProviders,
    ).toHaveBeenCalledWith('project-1');
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('encrypts and stores provider key material in SelfHosted without passing plaintext to the repository', async () => {
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue(project),
      upsertAiProjectCredential: jest.fn().mockResolvedValue(undefined),
    };
    const { service, supabase } = createService(authRepository);

    await expect(
      service.upsertProjectCredential(request, 'project-1', 'openai', {
        apiKey: '  sk-provider-secret  ',
      } as never),
    ).resolves.toEqual({
      projectId: 'project-1',
      provider: 'openai',
      configured: true,
    });

    expect(encryptAiCredential).toHaveBeenCalledWith(
      'sk-provider-secret',
      'test-encryption-key',
    );
    expect(authRepository.upsertAiProjectCredential).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        provider: 'openai',
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        authTag: encrypted.authTag,
        keyVersion: 1,
        updatedByUserId: 'owner-1',
      }),
    );
    expect(
      JSON.stringify(authRepository.upsertAiProjectCredential.mock.calls),
    ).not.toContain('sk-provider-secret');
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('deletes a provider credential through SelfHosted after ownership validation', async () => {
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue(project),
      deleteAiProjectCredential: jest.fn().mockResolvedValue(true),
    };
    const { service, supabase } = createService(authRepository);

    await expect(
      service.deleteProjectCredential(request, 'project-1', 'anthropic'),
    ).resolves.toEqual({
      projectId: 'project-1',
      provider: 'anthropic',
      deleted: true,
    });
    expect(authRepository.deleteAiProjectCredential).toHaveBeenCalledWith(
      'project-1',
      'anthropic',
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('decrypts saved SelfHosted credentials for internal provider use', async () => {
    const authRepository = {
      getAiProjectCredential: jest.fn().mockResolvedValue({
        project_id: 'project-1',
        provider: 'openai',
        ciphertext: 'ciphertext',
        nonce: 'nonce',
        auth_tag: 'tag',
        key_version: 1,
        updated_by_user_id: 'owner-1',
        updated_at: '2026-11-08T00:00:00.000Z',
      }),
    };
    const { service, supabase } = createService(authRepository);

    await expect(
      service.getSavedProjectCredential('project-1', 'openai'),
    ).resolves.toBe('sk-provider-secret');
    expect(decryptAiCredential).toHaveBeenCalledWith(
      {
        ciphertext: 'ciphertext',
        nonce: 'nonce',
        authTag: 'tag',
        keyVersion: 1,
      },
      'test-encryption-key',
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('returns a safe status error when SelfHosted credential lookup fails', async () => {
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue(project),
      listAiProjectCredentialProviders: jest
        .fn()
        .mockRejectedValue(new Error('database internals')),
    };
    const { service } = createService(authRepository);
    await expect(
      service.getProjectCredentialStatus(request, 'project-1'),
    ).rejects.toThrow(new BadRequestException('AI_CREDENTIAL_STATUS_FAILED'));
  });
});
