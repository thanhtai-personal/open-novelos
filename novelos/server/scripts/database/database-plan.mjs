import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = resolve(fileURLToPath(new URL('.', import.meta.url)));
export const serverRoot = resolve(scriptDir, '../..');
export const databaseDir = join(serverRoot, 'database');
export const generatedDir = join(databaseDir, '.generated');

export function getMigrationFiles() {
  const migrationsDir = join(databaseDir, 'migrations');
  return readdirSync(migrationsDir)
    .filter((name) => /^\d{3}_.+\.sql$/.test(name))
    .sort((left, right) => left.localeCompare(right))
    .map((name) => join(migrationsDir, name));
}

export function getFreshDatabaseFiles() {
  const baseline = join(databaseDir, 'baseline.sql');
  return [baseline, ...getMigrationFiles()];
}

export function migrationHistoryTableSql() {
  return [
    'create table if not exists public.novelos_schema_migrations (',
    '  migration_name text primary key,',
    '  checksum text not null,',
    '  applied_at timestamptz not null default now()',
    ');',
  ].join('\n');
}

export function migrationHistoryInsertSql(file) {
  const name = basename(file).replaceAll("'", "''");
  const checksum = hashFile(file).replaceAll("'", "''");
  return [
    'insert into public.novelos_schema_migrations (migration_name, checksum)',
    `values ('${name}', '${checksum}')`,
    'on conflict (migration_name) do update',
    'set checksum = excluded.checksum, applied_at = excluded.applied_at;',
  ].join('\n');
}

export function buildFreshDatabaseBundle(files = getFreshDatabaseFiles()) {
  return files
    .map((file, index) => {
      const isBaseline = index === 0;
      const relativeName = isBaseline
        ? `database/${basename(file)}`
        : `database/migrations/${basename(file)}`;
      const sql = readFileSync(file, 'utf8').trimEnd();
      return [
        `-- ============================================================`,
        `-- NovelOS fresh database step ${index + 1}: ${relativeName}`,
        `-- ============================================================`,
        sql,
        isBaseline ? migrationHistoryTableSql() : migrationHistoryInsertSql(file),
        '',
      ].join('\n');
    })
    .join('\n');
}

export function hashFile(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
