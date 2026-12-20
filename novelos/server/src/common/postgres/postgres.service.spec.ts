import { ServiceUnavailableException } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';

jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }),
    connect: jest.fn(),
    end: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('PostgresService', () => {
  const originalUrl = process.env.SELFHOSTED_DATABASE_URL;
  const originalPoolMax = process.env.SELFHOSTED_PG_POOL_MAX;
  const originalAuthDataEnabled = process.env.SELFHOSTED_AUTH_DATA_ENABLED;
  const originalDatabaseRequired = process.env.SELFHOSTED_DATABASE_REQUIRED;

  afterEach(() => {
    jest.clearAllMocks();
    if (originalUrl === undefined) delete process.env.SELFHOSTED_DATABASE_URL;
    else process.env.SELFHOSTED_DATABASE_URL = originalUrl;
    if (originalPoolMax === undefined) delete process.env.SELFHOSTED_PG_POOL_MAX;
    else process.env.SELFHOSTED_PG_POOL_MAX = originalPoolMax;
    if (originalAuthDataEnabled === undefined) delete process.env.SELFHOSTED_AUTH_DATA_ENABLED;
    else process.env.SELFHOSTED_AUTH_DATA_ENABLED = originalAuthDataEnabled;
    if (originalDatabaseRequired === undefined) delete process.env.SELFHOSTED_DATABASE_REQUIRED;
    else process.env.SELFHOSTED_DATABASE_REQUIRED = originalDatabaseRequired;
  });

  it('does not create a pool while SelfHosted is not configured', async () => {
    delete process.env.SELFHOSTED_DATABASE_URL;
    process.env.SELFHOSTED_DATABASE_REQUIRED = 'false';
    process.env.SELFHOSTED_AUTH_DATA_ENABLED = 'false';
    const service = new PostgresService(new AppConfigService());

    await service.onModuleInit();

    expect(service.isConfigured).toBe(false);
    expect(Pool).not.toHaveBeenCalled();
    await expect(service.query('SELECT 1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does not connect merely because an optional SelfHosted URL is present', async () => {
    process.env.SELFHOSTED_DATABASE_URL = 'postgres://app:secret@127.0.0.1:5432/novelos';
    delete process.env.SELFHOSTED_DATABASE_REQUIRED;
    delete process.env.SELFHOSTED_AUTH_DATA_ENABLED;
    const service = new PostgresService(new AppConfigService());

    await service.onModuleInit();

    expect(service.isConfigured).toBe(true);
    expect(service.isReady).toBe(true);
    expect(Pool).not.toHaveBeenCalled();
  });

  it('fails startup when Auth data cutover is enabled without a database URL', async () => {
    delete process.env.SELFHOSTED_DATABASE_URL;
    process.env.SELFHOSTED_AUTH_DATA_ENABLED = 'true';
    const service = new PostgresService(new AppConfigService());

    await expect(service.onModuleInit()).rejects.toThrow(
      'Missing SELFHOSTED_DATABASE_URL',
    );
    expect(service.isReady).toBe(false);
  });

  it('creates and closes a bounded pool when explicitly configured', async () => {
    process.env.SELFHOSTED_DATABASE_URL = 'postgres://app:secret@127.0.0.1:5432/novelos';
    process.env.SELFHOSTED_DATABASE_REQUIRED = 'true';
    process.env.SELFHOSTED_PG_POOL_MAX = '6';
    const service = new PostgresService(new AppConfigService());

    await service.onModuleInit();

    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString: process.env.SELFHOSTED_DATABASE_URL,
        max: 6,
        application_name: 'novelos-api',
      }),
    );
    await service.onModuleDestroy();
    expect((Pool as unknown as jest.Mock).mock.results[0].value.end).toHaveBeenCalledTimes(1);
  });

  it('passes SQL parameters separately to the PostgreSQL driver', async () => {
    process.env.SELFHOSTED_DATABASE_URL = 'postgres://app:secret@127.0.0.1:5432/novelos';
    process.env.SELFHOSTED_DATABASE_REQUIRED = 'true';
    const service = new PostgresService(new AppConfigService());
    await service.onModuleInit();
    const pool = (Pool as unknown as jest.Mock).mock.results[0].value;

    await service.query('SELECT $1::integer AS value', [42]);

    expect(pool.query).toHaveBeenLastCalledWith(
      'SELECT $1::integer AS value',
      [42],
    );
    await service.onModuleDestroy();
  });

  it('commits successful transactions and releases the client', async () => {
    process.env.SELFHOSTED_DATABASE_URL = 'postgres://app:secret@127.0.0.1:5432/novelos';
    process.env.SELFHOSTED_DATABASE_REQUIRED = 'true';
    const service = new PostgresService(new AppConfigService());
    await service.onModuleInit();
    const pool = (Pool as unknown as jest.Mock).mock.results[0].value;
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
      release: jest.fn(),
    };
    pool.connect.mockResolvedValue(client);

    const result = await service.transaction(async (connection) => {
      await connection.query('SELECT 1');
      return 'committed';
    });

    expect(result).toBe('committed');
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN',
      'SELECT 1',
      'COMMIT',
    ]);
    expect(client.release).toHaveBeenCalledTimes(1);
    await service.onModuleDestroy();
  });

  it('rolls back failed work and always releases the client', async () => {
    process.env.SELFHOSTED_DATABASE_URL = 'postgres://app:secret@127.0.0.1:5432/novelos';
    process.env.SELFHOSTED_DATABASE_REQUIRED = 'true';
    const client = {
      query: jest.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
      release: jest.fn(),
    };
    const config = new AppConfigService();
    const service = new PostgresService(config);
    await service.onModuleInit();
    const pool = (Pool as unknown as jest.Mock).mock.results[0].value;
    pool.connect.mockResolvedValue(client);
    const failure = new Error('business operation failed');

    await expect(
      service.transaction(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(2, 'ROLLBACK');
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});