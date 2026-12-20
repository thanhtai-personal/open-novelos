import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveSelfHostedAdminDatabaseUrl } from './database-target.mjs';

/**
 * Applies the historical Supabase SQL stream (baseline + migrations) to plain
 * SelfHosted PostgreSQL through a small, explicit compatibility transform.
 *
 * Order on a fresh SelfHosted database:
 *   1. node selfhosted-legacy.mjs --apply     (this script; own history table)
 *   2. db:selfhosted:migrate                  (native migrations; replace triggers/functions
 *                                           they own and tighten runtime grants)
 *   3. node selfhosted-legacy.mjs --grants    (runtime grants for legacy-only tables)
 */
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const databaseDirectory = path.resolve(scriptDirectory, '../../database');
const legacyMigrationsDirectory = path.join(databaseDirectory, 'migrations');
const nativeMigrationsDirectory = path.join(databaseDirectory, 'selfhosted/migrations');
const baselineFile = path.join(databaseDirectory, 'baseline.sql');
const historyTable = 'public.novelos_selfhosted_legacy_migrations';

export const compatibilityShimSql = `
do $shim$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated', 'service_role']
  loop
    if not exists (select 1 from pg_roles where rolname = v_role) then
      execute format('create role %I nologin', v_role);
    end if;
  end loop;
end;
$shim$;
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists unaccent with schema public;
`;

/** Removes the Supabase-only constructs found in the audited stream. */
export function transformLegacySql(sql) {
  return sql
    .replace(
      /\s+references\s+auth\.users\s*\(\s*id\s*\)(\s+on\s+delete\s+(cascade|set\s+null|restrict|no\s+action))?/gi,
      '',
    )
    .replace(/drop\s+trigger\s+if\s+exists\s+\w+\s+on\s+auth\.users\s*;/gi, '')
    .replace(/create\s+trigger\s+\w+[^;]*?\bon\s+auth\.users\b[^;]*;/gi, '')
    .replace(/(drop|create)\s+policy\b[^;]*;/gi, '')
    .replace(/alter\s+table\s+[^;]*?(enable|force|disable|no\s+force)\s+row\s+level\s+security\s*;/gi, '')
    .replace(/insert\s+into\s+storage\.[a-z_]+[^;]*;/gi, '');
}

/** Returns constructs still incompatible with plain PostgreSQL after transformation. */
export function findResidualIncompatibilities(sql) {
  const code = sql.replace(/--[^\n]*/g, '');
  const findings = [];
  if (/\bauth\.(users|uid|jwt|role)\b/i.test(code)) findings.push('auth schema reference');
  if (/\bstorage\.(buckets|objects)\b/i.test(code)) findings.push('storage schema reference');
  if (/\bcreate\s+policy\b/i.test(code)) findings.push('row level security policy');
  return findings;
}

export function checksum(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Data-only seeds that require pre-existing production rows (e.g. a project slug).
 * On a fresh SelfHosted database those rows do not exist yet; the data arrives with the
 * Supabase import, so these steps are recorded as applied without executing.
 */
export const dataOnlySeedMigrations = new Set(['165_project_skill_index_to_database.sql']);

export function loadLegacySteps() {
  const migrationFiles = readdirSync(legacyMigrationsDirectory)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort((left, right) => left.localeCompare(right))
    .map((name) => path.join(legacyMigrationsDirectory, name));
  return [baselineFile, ...migrationFiles].map((file) => {
    const original = readFileSync(file, 'utf8');
    const sql = transformLegacySql(original);
    return {
      filename: path.basename(file),
      sql,
      checksum: checksum(sql),
      residual: findResidualIncompatibilities(sql),
    };
  });
}

/** Tables defined by native SelfHosted migrations keep their least-privilege grants. */
export function nativeOwnedTables() {
  const tables = new Set();
  for (const name of readdirSync(nativeMigrationsDirectory).filter((n) => n.endsWith('.sql'))) {
    const sql = readFileSync(path.join(nativeMigrationsDirectory, name), 'utf8');
    for (const match of sql.matchAll(/create\s+table\s+if\s+not\s+exists\s+public\.([a-z_0-9]+)/gi)) {
      tables.add(match[1]);
    }
  }
  return [...tables].sort();
}

export function runtimeGrantsSql(ownedTables = nativeOwnedTables()) {
  const list = ownedTables.map((name) => `'${name}'`).join(', ');
  return `
do $grants$
declare
  v_table record;
begin
  if not exists (select 1 from pg_roles where rolname = 'novelos_app') then
    raise notice 'novelos_app role is missing; skipping runtime grants';
    return;
  end if;
  grant usage on schema public to novelos_app;
  for v_table in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relname not like 'novelos\\_%'
      and c.relname <> all (array[${list}]::text[])
  loop
    execute format('grant select, insert, update, delete on public.%I to novelos_app', v_table.relname);
  end loop;
  grant usage, select on all sequences in schema public to novelos_app;
  grant execute on all functions in schema public to novelos_app;
end;
$grants$;
`;
}

export function parseMode(args = []) {
  const supported = new Set(['--plan', '--apply', '--verify', '--grants']);
  const unknown = args.filter((arg) => !supported.has(arg));
  if (unknown.length > 0) throw new Error(`Unsupported argument: ${unknown.join(', ')}`);
  const selected = args.filter((arg) => supported.has(arg));
  if (selected.length > 1) throw new Error('Choose only one of --plan, --apply, --verify, --grants');
  return selected[0]?.slice(2) ?? 'plan';
}

async function readApplied(client) {
  const table = await client.query(`select to_regclass('${historyTable}') is not null as exists`);
  if (!table.rows[0].exists) return new Map();
  const result = await client.query(`select filename, checksum from ${historyTable}`);
  return new Map(result.rows.map((row) => [row.filename, row.checksum]));
}

async function run() {
  const mode = parseMode(process.argv.slice(2));
  const steps = loadLegacySteps();
  const blocked = steps.filter((step) => step.residual.length > 0);
  if (blocked.length > 0 && mode !== 'plan') {
    throw new Error(
      `Unsupported constructs remain: ${blocked.map((s) => `${s.filename} (${s.residual.join(', ')})`).join('; ')}`,
    );
  }

  if (mode === 'plan' && !process.env.SELFHOSTED_ADMIN_DATABASE_URL) {
    for (const step of steps) {
      console.log(`${step.residual.length ? 'BLOCKED' : 'READY'} ${step.filename} ${step.checksum}`);
    }
    return;
  }

  const { Pool } = await import('pg');
  const pool = new Pool({
    connectionString: resolveSelfHostedAdminDatabaseUrl(),
    max: 1,
    connectionTimeoutMillis: 5_000,
    application_name: 'novelos-selfhosted-legacy-migrator',
  });
  try {
    const client = await pool.connect();
    let locked = false;
    try {
      if (mode === 'apply' || mode === 'grants') {
        await client.query("select pg_advisory_lock(hashtext('novelos-selfhosted-migrations'), 2)");
        locked = true;
      }
      if (mode === 'grants') {
        await client.query(runtimeGrantsSql());
        console.log('Runtime grants applied for legacy-only tables.');
        return;
      }
      if (mode === 'apply') {
        await client.query(compatibilityShimSql);
        await client.query(
          `create table if not exists ${historyTable} (filename text primary key, checksum text not null, applied_at timestamptz not null default now())`,
        );
      }
      const applied = await readApplied(client);
      for (const [filename, existing] of applied) {
        const step = steps.find((item) => item.filename === filename);
        if (!step) throw new Error(`Database has legacy record missing from source tree: ${filename}`);
        if (step.checksum !== existing) {
          throw new Error(`Checksum mismatch for ${filename}; add a new migration instead of editing history`);
        }
      }
      if (mode === 'plan' || mode === 'verify') {
        const pending = steps.filter((step) => !applied.has(step.filename));
        if (mode === 'verify' && pending.length > 0) {
          throw new Error(`Legacy schema incomplete; pending: ${pending.map((s) => s.filename).join(', ')}`);
        }
        for (const step of steps) console.log(`${applied.has(step.filename) ? 'APPLIED' : 'PENDING'} ${step.filename}`);
        return;
      }
      for (const step of steps) {
        if (applied.has(step.filename)) {
          console.log(`SKIP ${step.filename}`);
          continue;
        }
        await client.query('BEGIN');
        try {
          const seedOnly = dataOnlySeedMigrations.has(step.filename);
          if (!seedOnly) await client.query(step.sql);
          await client.query(`insert into ${historyTable} (filename, checksum) values ($1, $2)`, [
            step.filename,
            step.checksum,
          ]);
          await client.query('COMMIT');
          console.log(`${seedOnly ? 'SKIPPED (data-only seed)' : 'APPLIED'} ${step.filename}`);
        } catch (error) {
          await client.query('ROLLBACK');
          throw new Error(`${step.filename}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } finally {
      if (locked) {
        await client.query("select pg_advisory_unlock(hashtext('novelos-selfhosted-migrations'), 2)").catch(() => {});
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
