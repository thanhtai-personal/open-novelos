import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';

type HealthStatus = 'ok' | 'degraded';

@Injectable()
export class HealthService {
  constructor(
    private readonly config: AppConfigService,
    private readonly postgres: PostgresService,
  ) {}

  getLiveness(): {
    status: 'ok';
    service: 'apps/server';
    timestamp: string;
  } {
    return {
      status: 'ok',
      service: 'apps/server',
      timestamp: new Date().toISOString(),
    };
  }

  getReadiness(): {
    status: HealthStatus;
    service: 'apps/server';
    checks: {
      supabaseEnv: boolean;
      apiBaseUrl: boolean;
      corsPolicy: boolean;
      selfhostedPostgres: boolean;
    };
    timestamp: string;
  } {
    const checks = {
      supabaseEnv: Boolean(
        this.config.supabaseUrl &&
        this.config.supabaseAnonKey &&
        this.config.supabaseServiceRoleKey,
      ),
      apiBaseUrl: Boolean(this.config.nestApiBaseUrl),
      corsPolicy:
        !this.config.isProduction || this.config.corsAllowedOrigins.length > 0,
      selfhostedPostgres: this.postgres.isReady,
    };

    return {
      status:
        checks.supabaseEnv &&
        checks.apiBaseUrl &&
        checks.corsPolicy &&
        checks.selfhostedPostgres
          ? 'ok'
          : 'degraded',
      service: 'apps/server',
      checks,
      timestamp: new Date().toISOString(),
    };
  }
}
