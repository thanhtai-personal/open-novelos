import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { AdminLandingSettingsService } from '@server/root/modules/admin/admin-landing-settings.service';
import type { AuthService } from '@server/root/modules/auth/auth.service';
import type { SupabaseService } from '@server/root/common/supabase/supabase.service';

describe('AdminLandingSettingsService', () => {
  const request = {} as Request;

  it('reads and writes landing settings through SelfHosted when profile routing is enabled', async () => {
    const row = {
      setting_key: 'landing',
      landing_music_url: 'https://cdn.example.test/selfhosted.mp3',
      updated_by: 'admin-id',
      updated_at: '2026-11-08T00:00:00.000Z',
    };
    const auth = {
      requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-id' }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const authRepository = {
      getLandingSettings: jest.fn().mockResolvedValue(row),
      updateLandingSettings: jest.fn().mockResolvedValue(row),
    };
    const service = new AdminLandingSettingsService(
      auth as unknown as AuthService,
      supabase as unknown as SupabaseService,
      { selfhostedAuthDataEnabled: true } as never,
      authRepository as never,
    );

    await expect(service.getPublicLandingSettings()).resolves.toEqual({
      musicUrl: row.landing_music_url,
    });
    await expect(service.getAdminLandingSettings(request)).resolves.toEqual({
      musicUrl: row.landing_music_url,
    });
    await expect(service.updateLandingSettings(request, {
      musicUrl: row.landing_music_url,
    })).resolves.toEqual({ musicUrl: row.landing_music_url });

    expect(authRepository.getLandingSettings).toHaveBeenCalledTimes(2);
    expect(authRepository.updateLandingSettings).toHaveBeenCalledWith(
      'admin-id',
      row.landing_music_url,
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('requires an admin before reading or changing the music URL', async () => {
    const auth = {
      requireAdmin: jest.fn().mockRejectedValue(new ForbiddenException()),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const service = new AdminLandingSettingsService(
      auth as unknown as AuthService,
      supabase as unknown as SupabaseService,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    await expect(
      service.getAdminLandingSettings(request),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateLandingSettings(request, {
        musicUrl: 'https://cdn.example.test/music.mp3',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('rejects an unsafe URL before writing to the database', async () => {
    const auth = {
      requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-id' }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const service = new AdminLandingSettingsService(
      auth as unknown as AuthService,
      supabase as unknown as SupabaseService,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    await expect(
      service.updateLandingSettings(request, {
        musicUrl: 'http://example.test/music.mp3',
      }),
    ).rejects.toThrow('LANDING_MUSIC_URL_INVALID');
    await expect(
      service.updateLandingSettings(request, {
        musicUrl: 'https://user:author@example.com/music.mp3',
      }),
    ).rejects.toThrow('LANDING_MUSIC_URL_INVALID');
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('stores an HTTPS URL and writes an admin audit event', async () => {
    const row = {
      setting_key: 'landing',
      landing_music_url: 'https://cdn.example.test/music.mp3',
      updated_by: 'admin-id',
      updated_at: '2026-09-13T00:00:00.000Z',
    };
    const single = jest.fn().mockResolvedValue({ data: row, error: null });
    const select = jest.fn().mockReturnValue({ single });
    const upsert = jest.fn().mockReturnValue({ select });
    const insert = jest.fn().mockResolvedValue({ error: null });
    const client = {
      from: jest.fn((table: string) =>
        table === 'site_settings' ? { upsert } : { insert },
      ),
    };
    const auth = {
      requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-id' }),
    };
    const supabase = {
      createServiceRoleClient: jest.fn().mockReturnValue(client),
    };
    const service = new AdminLandingSettingsService(
      auth as unknown as AuthService,
      supabase as unknown as SupabaseService,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    await expect(
      service.updateLandingSettings(request, {
        musicUrl: ' https://cdn.example.test/music.mp3 ',
      }),
    ).resolves.toEqual({ musicUrl: row.landing_music_url });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        setting_key: 'landing',
        landing_music_url: row.landing_music_url,
        updated_by: 'admin-id',
      }),
      { onConflict: 'setting_key' },
    );
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_id: 'admin-id',
        action: 'admin.site_settings.landing_music.update',
      }),
    );
  });
});
