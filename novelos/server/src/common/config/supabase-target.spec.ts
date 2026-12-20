import { resolveSupabaseTargetConfig } from '@server/root/common/config/supabase-target';
import { AppConfigService } from '@server/root/common/config/app-config.service';

describe('Supabase project selection', () => {
  const primary = {
    SUPABASE_URL: 'https://primary.supabase.co',
    SUPABASE_ANON_KEY: 'primary-anon',
    SUPABASE_SERVICE_ROLE_KEY: 'primary-service',
  };

  it('keeps the existing project as the default', () => {
    expect(resolveSupabaseTargetConfig(primary)).toEqual({
      target: 'primary',
      url: 'https://primary.supabase.co',
      anonKey: 'primary-anon',
      serviceRoleKey: 'primary-service',
    });
  });

  it('selects every credential from the secondary project', () => {
    expect(
      resolveSupabaseTargetConfig({
        ...primary,
        NOVELOS_DATABASE_TARGET: 'secondary',
        SUPABASE_URL_SECONDARY: 'https://secondary.supabase.co',
        SUPABASE_ANON_KEY_SECONDARY: 'secondary-anon',
        SUPABASE_SERVICE_ROLE_KEY_SECONDARY: 'secondary-service',
      }),
    ).toEqual({
      target: 'secondary',
      url: 'https://secondary.supabase.co',
      anonKey: 'secondary-anon',
      serviceRoleKey: 'secondary-service',
    });
  });

  it('never fills missing secondary credentials from primary', () => {
    expect(
      resolveSupabaseTargetConfig({
        ...primary,
        NOVELOS_DATABASE_TARGET: 'secondary',
      }),
    ).toEqual({
      target: 'secondary',
      url: null,
      anonKey: null,
      serviceRoleKey: null,
    });
  });

  it('rejects an unknown target instead of silently using primary', () => {
    expect(() =>
      resolveSupabaseTargetConfig({
        ...primary,
        NOVELOS_DATABASE_TARGET: 'other',
      }),
    ).toThrow(/NOVELOS_DATABASE_TARGET/);
  });

  it('binds the runtime service to secondary and fails closed on missing secondary secrets', () => {
    const names = [
      'NOVELOS_DATABASE_TARGET',
      'SUPABASE_URL_SECONDARY',
      'SUPABASE_ANON_KEY_SECONDARY',
      'SUPABASE_SERVICE_ROLE_KEY_SECONDARY',
    ] as const;
    const previous = Object.fromEntries(
      names.map((name) => [name, process.env[name]]),
    );
    try {
      process.env.NOVELOS_DATABASE_TARGET = 'secondary';
      process.env.SUPABASE_URL_SECONDARY = 'https://secondary.supabase.co';
      process.env.SUPABASE_ANON_KEY_SECONDARY = 'secondary-anon';
      delete process.env.SUPABASE_SERVICE_ROLE_KEY_SECONDARY;
      expect(() => new AppConfigService().assertRequiredSupabaseEnv()).toThrow(
        /SUPABASE_SERVICE_ROLE_KEY_SECONDARY/,
      );
      process.env.SUPABASE_SERVICE_ROLE_KEY_SECONDARY = 'secondary-service';
      const config = new AppConfigService();
      expect(config.databaseTarget).toBe('secondary');
      expect(config.supabaseUrl).toBe('https://secondary.supabase.co');
      expect(config.supabaseServiceRoleKey).toBe('secondary-service');
    } finally {
      for (const name of names) {
        if (previous[name] === undefined) delete process.env[name];
        else process.env[name] = previous[name];
      }
    }
  });
});
