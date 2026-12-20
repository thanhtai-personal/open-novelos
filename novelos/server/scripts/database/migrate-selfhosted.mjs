import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Pool } from 'pg';
import { resolveSelfHostedAdminDatabaseUrl } from './database-target.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(
  scriptDirectory,
  '../../database/selfhosted/migrations',
);
const metadataTable = 'public.novelos_selfhosted_migrations';

export function parseMode(args = []) {
  const supported = new Set(['--plan', '--apply', '--verify']);
  const unknown = args.filter((arg) => !supported.has(arg));
  if (unknown.length > 0) {
    throw new Error(`Unsupported argument: ${unknown.join(', ')}`);
  }
  const selected = args.filter((arg) => supported.has(arg));
  if (selected.length > 1) {
    throw new Error('Choose only one of --plan, --apply, or --verify');
  }
  return selected[0]?.slice(2) ?? 'plan';
}

export function checksum(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

export async function loadMigrations(directory = migrationsDirectory) {
  const filenames = (await readdir(directory))
    .filter((filename) => filename.endsWith('.sql'))
    .sort((left, right) => left.localeCompare(right));

  return Promise.all(
    filenames.map(async (filename) => {
      const sql = await readFile(path.join(directory, filename), 'utf8');
      return { filename, sql, checksum: checksum(sql) };
    }),
  );
}

async function readAppliedMigrations(client) {
  const table = await client.query(
    "select to_regclass('public.novelos_selfhosted_migrations') is not null as exists",
  );
  if (!table.rows[0].exists) return new Map();

  const result = await client.query(
    `select filename, checksum from ${metadataTable} order by filename`,
  );
  return new Map(result.rows.map((row) => [row.filename, row.checksum]));
}

function assertNoUnknownMigrations(migrations, applied) {
  const known = new Set(migrations.map((migration) => migration.filename));
  const unknown = [...applied.keys()].filter((filename) => !known.has(filename));
  if (unknown.length > 0) {
    throw new Error(
      `Database contains migration records missing from this source tree: ${unknown.join(', ')}`,
    );
  }
}

function assertChecksumsMatch(migrations, applied) {
  for (const migration of migrations) {
    const existing = applied.get(migration.filename);
    if (existing && existing !== migration.checksum) {
      throw new Error(
        `Checksum mismatch for applied migration ${migration.filename}; add a new migration instead of editing history`,
      );
    }
  }
}

async function createMetadataTable(client) {
  await client.query(`
    create table if not exists ${metadataTable} (
      filename text primary key,
      checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
      applied_at timestamptz not null default now()
    )
  `);
}

async function run() {
  const mode = parseMode(process.argv.slice(2));
  const connectionString = resolveSelfHostedAdminDatabaseUrl();
  const migrations = await loadMigrations();
  if (migrations.length === 0) {
    throw new Error('No SelfHosted SQL migrations were found');
  }

  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5_000,
    application_name: 'novelos-selfhosted-migrator',
  });

  try {
    const client = await pool.connect();
    let migrationLockAcquired = false;
    try {
      if (mode === 'apply') {
        await client.query("select pg_advisory_lock(hashtext('novelos-selfhosted-migrations'), 1)");
        migrationLockAcquired = true;
        await createMetadataTable(client);
      }

      const applied = await readAppliedMigrations(client);
      assertNoUnknownMigrations(migrations, applied);
      assertChecksumsMatch(migrations, applied);

      if (mode === 'plan') {
        for (const migration of migrations) {
          const status = applied.has(migration.filename) ? 'APPLIED' : 'PENDING';
          console.log(`${status} ${migration.filename} ${migration.checksum}`);
        }
        return;
      }

      if (mode === 'verify') {
        const pending = migrations.filter(
          (migration) => !applied.has(migration.filename),
        );
        if (pending.length > 0) {
          throw new Error(
            `SelfHosted schema is incomplete; pending: ${pending.map((item) => item.filename).join(', ')}`,
          );
        }
        console.log(`Verified ${migrations.length} SelfHosted migrations.`);
        return;
      }

      for (const migration of migrations) {
        if (applied.has(migration.filename)) {
          console.log(`SKIP ${migration.filename}`);
          continue;
        }

        await client.query('BEGIN');
        try {
          await client.query(migration.sql);
          await client.query(
            `insert into ${metadataTable} (filename, checksum) values ($1, $2)`,
            [migration.filename, migration.checksum],
          );
          await client.query('COMMIT');
          console.log(`APPLIED ${migration.filename}`);
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      }
    } finally {
      if (migrationLockAcquired) {
        try {
          await client.query("select pg_advisory_unlock(hashtext('novelos-selfhosted-migrations'), 1)");
        } catch (error) {
          console.error('Could not release SelfHosted migration advisory lock', error);
        }
      }
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
