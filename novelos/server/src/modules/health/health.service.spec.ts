import { AppConfigService } from '@server/root/common/config/app-config.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';
import { HealthService } from '@server/root/modules/health/health.service';

describe('HealthService SelfHosted readiness', () => {
  const config = {
    supabaseUrl: 'https://auth.example.test',
    supabaseAnonKey: 'anon-key',
    supabaseServiceRoleKey: 'service-role-key',
    nestApiBaseUrl: 'https://api.example.test',
    isProduction: false,
    corsAllowedOrigins: [],
  } as unknown as AppConfigService;

  it('keeps readiness healthy when SelfHosted is optional and not configured', () => {
    const postgres = { isReady: true } as PostgresService;
    const readiness = new HealthService(config, postgres).getReadiness();

    expect(readiness.status).toBe('ok');
    expect(readiness.checks.selfhostedPostgres).toBe(true);
  });

  it('degrades readiness when SelfHosted is required but its pool is not ready', () => {
    const postgres = { isReady: false } as PostgresService;
    const readiness = new HealthService(config, postgres).getReadiness();

    expect(readiness.status).toBe('degraded');
    expect(readiness.checks.selfhostedPostgres).toBe(false);
  });
});
