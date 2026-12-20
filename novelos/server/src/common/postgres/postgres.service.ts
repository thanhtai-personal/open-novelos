import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CustomTypesConfig,
  Pool,
  PoolClient,
  QueryResult,
  QueryResultRow,
  types,
} from 'pg';
import { AppConfigService } from '@server/root/common/config/app-config.service';

const TIMESTAMP_OID = 1114;
const TIMESTAMPTZ_OID = 1184;

/**
 * The former Supabase/PostgREST layer returned timestamps as ISO strings, and
 * API/MCP output schemas declare them as strings. node-postgres returns Date
 * objects by default, which fails output validation, so keep them as strings.
 */
const isoTimestampTypes: CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: string) => {
    if (oid === TIMESTAMPTZ_OID) {
      return (value: string) => {
        const time = Date.parse(value);
        return Number.isNaN(time) ? value : new Date(time).toISOString();
      };
    }
    if (oid === TIMESTAMP_OID)
      return (value: string) => value.replace(' ', 'T');
    return types.getTypeParser(oid, format as 'text' | 'binary');
  }) as CustomTypesConfig['getTypeParser'],
};

@Injectable()
export class PostgresService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostgresService.name);
  private pool: Pool | null = null;

  constructor(private readonly config: AppConfigService) {}

  get isConfigured(): boolean {
    return Boolean(this.config.selfhostedDatabaseUrl);
  }

  get isReady(): boolean {
    return this.pool !== null;
  }

  async onModuleInit(): Promise<void> {
    this.config.assertRequiredSelfHostedDatabaseEnv();
    const pool = new Pool({
      connectionString: this.config.selfhostedDatabaseUrl as string,
      max: this.config.selfhostedPoolMax,
      idleTimeoutMillis: this.config.selfhostedPoolIdleTimeoutMs,
      connectionTimeoutMillis: this.config.selfhostedPoolConnectionTimeoutMs,
      statement_timeout: this.config.selfhostedPoolStatementTimeoutMs,
      application_name: 'novelos-api',
      types: isoTimestampTypes,
    });

    pool.on('error', (error: Error) => {
      this.logger.error(
        'Unexpected error from an idle PostgreSQL client',
        error.stack,
      );
    });

    try {
      await pool.query('SELECT 1');
      this.pool = pool;
      this.logger.log('SelfHosted PostgreSQL connection pool is ready');
    } catch (error) {
      await pool.end();
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.pool) return;
    const pool = this.pool;
    this.pool = null;
    await pool.end();
  }

  /** Raw pool for the PostgREST-compatible client; same least-privilege runtime role as query(). */
  get compatPool(): Pool {
    return this.requirePool();
  }

  async query<Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: readonly unknown[],
  ): Promise<QueryResult<Row>> {
    return this.requirePool().query<Row>(text, values ? [...values] : []);
  }

  async transaction<Result>(
    work: (client: PoolClient) => Promise<Result>,
  ): Promise<Result> {
    const client = await this.requirePool().connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        this.logger.error(
          'PostgreSQL transaction rollback failed',
          rollbackError instanceof Error
            ? rollbackError.stack
            : String(rollbackError),
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  private requirePool(): Pool {
    if (!this.pool) {
      throw new ServiceUnavailableException(
        'SelfHosted PostgreSQL is not configured or has not been initialized',
      );
    }
    return this.pool;
  }
}
