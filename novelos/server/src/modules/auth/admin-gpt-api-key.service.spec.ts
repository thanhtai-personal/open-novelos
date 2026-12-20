import { UnauthorizedException } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AdminGptApiKeyService } from '@server/root/modules/auth/admin-gpt-api-key.service';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

describe('AdminGptApiKeyService business-repository routing', () => {
  let supabase: { createServiceRoleClient: jest.Mock };
  let config: Record<string, never>;
  let repository: Record<string, jest.Mock>;
  let service: AdminGptApiKeyService;

  const admin: AuthUser = {
    id: 'admin-1',
    email: 'author@example.com',
    role: 'admin',
    status: 'active',
    displayName: 'Admin',
    avatarUrl: null,
  };

  const row = {
    id: 'key-1',
    user_id: 'admin-1',
    label: 'Primary key',
    token_prefix: 'novelos_admin_gpt_test…',
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    revoked_at: null,
    last_used_at: null,
    created_at: new Date(Date.now() - 86_400_000).toISOString(),
  };

  beforeEach(() => {
    supabase = { createServiceRoleClient: jest.fn() };
    config = {};
    repository = {
      authenticateAdminGptApiKey: jest.fn(),
      findAppUser: jest.fn(),
      listAdminGptApiKeys: jest.fn(),
      createAdminGptApiKey: jest.fn(),
      revokeAdminGptApiKey: jest.fn(),
    };
    service = new AdminGptApiKeyService(
      supabase as unknown as SupabaseService,
      config as unknown as AppConfigService,
      repository as unknown as AuthRepository,
    );
  });

  it('authenticates a business-repository key, updates usage atomically, and resolves its owner from the business repository', async () => {
    repository.authenticateAdminGptApiKey.mockResolvedValue({
      id: row.id,
      user_id: admin.id,
    });
    repository.findAppUser.mockResolvedValue({
      id: admin.id,
      email: admin.email,
      role: admin.role,
      status: admin.status,
      display_name: admin.displayName,
      avatar_url: admin.avatarUrl,
    });

    await expect(
      service.authenticate('novelos_admin_gpt_test-token'),
    ).resolves.toMatchObject({ id: admin.id, role: 'admin' });

    expect(repository.authenticateAdminGptApiKey).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9]{64}$/),
      expect.any(String),
    );
    expect(repository.findAppUser).toHaveBeenCalledWith(admin.id);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('rejects a key whose stored record is missing or expired', async () => {
    repository.authenticateAdminGptApiKey.mockResolvedValue(null);

    await expect(
      service.authenticate('novelos_admin_gpt_unknown'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repository.findAppUser).not.toHaveBeenCalled();
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('lists business-repository keys for the requested owner', async () => {
    repository.listAdminGptApiKeys.mockResolvedValue([row]);

    await expect(service.list(admin.id)).resolves.toMatchObject([
      { id: row.id, label: row.label, status: 'active' },
    ]);
    expect(repository.listAdminGptApiKeys).toHaveBeenCalledWith(admin.id);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('creates a business-repository key while storing only its hash and display prefix', async () => {
    repository.createAdminGptApiKey.mockResolvedValue(row);

    const result = await service.create(admin, ' Primary key ', 30);

    expect(result).toMatchObject({
      id: row.id,
      label: row.label,
      apiKey: expect.stringMatching(/^novelos_admin_gpt_/),
    });
    expect(repository.createAdminGptApiKey).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: admin.id,
        label: 'Primary key',
        tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        tokenPrefix: expect.stringMatching(/^novelos_admin_gpt_/),
        expiresAt: expect.any(String),
      }),
    );
    const saved = repository.createAdminGptApiKey.mock.calls[0][0];
    expect(saved.tokenHash).not.toBe(result.apiKey);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('revokes a business-repository key only for its owner', async () => {
    repository.revokeAdminGptApiKey.mockResolvedValue({
      ...row,
      revoked_at: new Date().toISOString(),
    });

    await expect(service.revoke(admin.id, row.id)).resolves.toMatchObject({
      id: row.id,
      status: 'revoked',
    });
    expect(repository.revokeAdminGptApiKey).toHaveBeenCalledWith(
      admin.id,
      row.id,
      expect.any(String),
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});
