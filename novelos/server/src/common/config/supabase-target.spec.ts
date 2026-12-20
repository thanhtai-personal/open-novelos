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

  it('ignores secondary-project env and always resolves the primary project', () => {
    expect(
      resolveSupabaseTargetConfig({
        ...primary,
        NOVELOS_DATABASE_TARGET: 'secondary',
        SUPABASE_URL_SECONDARY: 'https://secondary.supabase.co',
        SUPABASE_ANON_KEY_SECONDARY: 'secondary-anon',
        SUPABASE_SERVICE_ROLE_KEY_SECONDARY: 'secondary-service',
      }),
    ).toEqual({
      target: 'primary',
      url: 'https://primary.supabase.co',
      anonKey: 'primary-anon',
      serviceRoleKey: 'primary-service',
    });
    expect(
      resolveSupabaseTargetConfig({
        ...primary,
        NOVELOS_DATABASE_TARGET: 'other',
      }),
    ).toEqual({
      target: 'primary',
      url: 'https://primary.supabase.co',
      anonKey: 'primary-anon',
      serviceRoleKey: 'primary-service',
    });
  });

  it('binds the runtime service to the primary project, ignoring secondary env', () => {
    const names = [
      'NOVELOS_DATABASE_TARGET',
      'SUPABASE_URL',
      'SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_URL_SECONDARY',
      'SUPABASE_ANON_KEY_SECONDARY',
      'SUPABASE_SERVICE_ROLE_KEY_SECONDARY',
    ] as const;
    const previous = Object.fromEntries(
      names.map((name) => [name, process.env[name]]),
    );
    try {
      process.env.NOVELOS_DATABASE_TARGET = 'secondary';
      process.env.SUPABASE_URL = 'https://primary.supabase.co';
      process.env.SUPABASE_ANON_KEY = 'primary-anon';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'primary-service';
      process.env.SUPABASE_URL_SECONDARY = 'https://secondary.supabase.co';
      process.env.SUPABASE_ANON_KEY_SECONDARY = 'secondary-anon';
      process.env.SUPABASE_SERVICE_ROLE_KEY_SECONDARY = 'secondary-service';
      const config = new AppConfigService();
      expect(() => config.assertRequiredSupabaseEnv()).not.toThrow();
      expect(config.databaseTarget).toBe('primary');
      expect(config.supabaseUrl).toBe('https://primary.supabase.co');
      expect(config.supabaseServiceRoleKey).toBe('primary-service');
    } finally {
      for (const name of names) {
        if (previous[name] === undefined) delete process.env[name];
        else process.env[name] = previous[name];
      }
    }
  });
});
