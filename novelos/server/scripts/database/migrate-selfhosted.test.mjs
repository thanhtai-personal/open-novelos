import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checksum,
  loadMigrations,
  parseMode,
} from './migrate-selfhosted.mjs';

test('SelfHosted schema migration runner uses the separate DBA URL', async () => {
  const runnerPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    './migrate-selfhosted.mjs',
  );
  const runner = await readFile(runnerPath, 'utf8');
  assert.ok(runner.includes('resolveSelfHostedAdminDatabaseUrl'));
  assert.ok(!runner.includes('resolveSelfHostedDatabaseUrl'));
});

test('SelfHosted migration runner defaults to a non-mutating plan', () => {
  assert.equal(parseMode([]), 'plan');
  assert.equal(parseMode(['--plan']), 'plan');
});

test('SelfHosted migration runner accepts explicit apply and verify modes', () => {
  assert.equal(parseMode(['--apply']), 'apply');
  assert.equal(parseMode(['--verify']), 'verify');
});

test('SelfHosted migration runner rejects conflicting or unknown modes', () => {
  assert.throws(() => parseMode(['--apply', '--verify']), /Choose only one/);
  assert.throws(() => parseMode(['--drop-database']), /Unsupported argument/);
});

test('migration checksums use stable SHA-256 digests', () => {
  assert.equal(
    checksum('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('Auth runtime grants follow the AuthRepository least-privilege contract', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/001_auth_identity_and_security.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  const runtimeGrantBlock = sql.match(/-- Grant only the operations exercised by AuthRepository\.([\s\S]*?)\n  end if;/)?.[1];

  assert.ok(runtimeGrantBlock, 'expected explicit per-table runtime grants');
  assert.match(runtimeGrantBlock, /grant select, insert, update, delete on public\.app_users to novelos_app/i);
  assert.match(runtimeGrantBlock, /grant select, insert on public\.app_user_login_events to novelos_app/i);
  assert.match(runtimeGrantBlock, /grant select, insert, update on public\.revoked_auth_sessions to novelos_app/i);
  assert.match(runtimeGrantBlock, /grant select, insert, update on public\.auth_login_attempts to novelos_app/i);
  assert.match(runtimeGrantBlock, /grant select, insert, update on public\.author_access_requests to novelos_app/i);
  assert.match(runtimeGrantBlock, /grant insert on public\.audit_logs to novelos_app/i);
  assert.doesNotMatch(runtimeGrantBlock, /grant select, insert, update, delete on public\.app_user_login_events/i);
  assert.doesNotMatch(runtimeGrantBlock, /grant .* on all tables/i);
});

test('SelfHosted Story audit migration preserves the Supabase audit event shape', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/002_story_audit_compatibility.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  for (const column of [
    'project_id uuid',
    'actor_type text',
    'actor_external_id text',
    'story_target_type text',
    'story_target_id text',
    'payload_json jsonb',
  ]) {
    assert.ok(sql.includes(column), `missing audit compatibility column: ${column}`);
  }
  assert.ok(sql.includes('grant select, insert on public.audit_logs to novelos_app'));
  assert.ok(!sql.includes('grant update on public.audit_logs to novelos_app'));
  assert.ok(!sql.includes('grant delete on public.audit_logs to novelos_app'));
  assert.ok(sql.includes("if exists (select 1 from pg_roles where rolname = 'novelos_app')"));
});

test('SelfHosted admin GPT API key migration grants only required runtime operations', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/004_admin_gpt_api_keys.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /user_id uuid not null references public\.app_users\(id\) on delete cascade/i);
  assert.match(sql, /token_hash text not null unique/i);
  assert.match(sql, /expires_at > created_at/i);
  assert.match(sql, /grant select, insert, update on public\.admin_gpt_api_keys to novelos_app/i);
  assert.doesNotMatch(sql, /grant .*delete.* on public\.admin_gpt_api_keys/i);
  assert.doesNotMatch(sql, /auth\.users|auth\.uid\s*\(|storage\./i);
});

test('SelfHosted migration files are sorted and contain no Supabase runtime dependencies', async () => {
  const migrations = await loadMigrations();
  assert.ok(migrations.length > 0);
  assert.deepEqual(
    migrations.map((migration) => migration.filename),
    [...migrations.map((migration) => migration.filename)].sort(),
  );

  for (const migration of migrations) {
    const executableSql = migration.sql.replace(/^\s*--.*$/gm, '');
    assert.doesNotMatch(executableSql, /\bauth\.users\b/i);
    assert.doesNotMatch(executableSql, /\bauth\.uid\s*\(/i);
    assert.doesNotMatch(executableSql, /\bstorage\.(buckets|objects)\b/i);
    assert.doesNotMatch(executableSql, /\b(grant|to)\s+(anon|authenticated|service_role)\b/i);
  }
});

test('SelfHosted project foundation preserves the accumulated project contract and least-privilege grants', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/005_projects.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /create table if not exists public\.projects/i);
  for (const column of [
    'id uuid primary key',
    'slug text not null',
    'name text not null',
    'status text not null',
    'active_knowledge_version bigint not null',
    'owner_user_id uuid references public\.app_users\(id\)',
    'sync_id uuid',
    'sync_revision bigint',
    'active_story_graph_snapshot_id uuid',
    'ai_supporter_learning_enabled boolean',
    'ai_supporter_learning_updated_at timestamptz',
  ]) {
    assert.match(sql, new RegExp(column, 'i'), `missing project contract: ${column}`);
  }
  assert.match(sql, /idx_projects_owner_slug_unique[\s\S]*?nulls not distinct/i);
  assert.match(sql, /idx_projects_sync_id_unique/i);
  assert.match(sql, /before update on public\.projects[\s\S]*?selfhosted_touch_project_updated_at/i);
  assert.match(sql, /before update on public\.projects[\s\S]*?selfhosted_bump_project_sync_revision/i);
  assert.match(sql, /create table if not exists public\.knowledge_versions/i);
  assert.match(sql, /create table if not exists public\.gpt_action_idempotency/i);
  assert.match(sql, /grant select, insert, update on public\.projects to novelos_app/i);
  assert.match(sql, /grant select, insert on public\.knowledge_versions to novelos_app/i);
  assert.match(sql, /grant select, insert, update, delete on public\.gpt_action_idempotency to novelos_app/i);
  assert.doesNotMatch(sql, /grant .*delete.* on public\.projects/i);
  assert.doesNotMatch(sql, /auth\.users|auth\.uid\s*\(|storage\./i);
});

test('SelfHosted workspace ownership transfer preserves atomic request constraints', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/006_workspace_owner_transfers.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /project_id uuid not null references public\.projects\(id\) on delete cascade/i);
  assert.match(sql, /current_owner_user_id uuid not null references public\.app_users\(id\)/i);
  assert.match(sql, /requested_owner_user_id uuid not null references public\.app_users\(id\)/i);
  assert.match(sql, /status in \('PENDING',\s*'APPROVED',\s*'REJECTED'\)/i);
  assert.match(sql, /check \(current_owner_user_id <> requested_owner_user_id\)/i);
  assert.match(sql, /unique index if not exists idx_workspace_owner_transfer_pending_project[\s\S]*?where status = 'PENDING'/i);
  assert.match(sql, /grant select, insert, update on public\.workspace_owner_transfer_requests to novelos_app/i);
  assert.doesNotMatch(sql, /grant .*delete.* on public\.workspace_owner_transfer_requests/i);
  assert.doesNotMatch(sql, /auth\.users|auth\.uid\s*\(|storage\./i);
});

test('SelfHosted encrypted AI project credentials preserve the Supabase schema and least-privilege boundary', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/007_ai_project_credentials.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /project_id uuid not null references public\.projects\(id\) on delete cascade/i);
  assert.match(sql, /provider text not null check \(provider in \('openai', 'anthropic'\)\)/i);
  for (const column of ['ciphertext text not null', 'nonce text not null', 'auth_tag text not null', 'key_version integer not null']) {
    assert.match(sql, new RegExp(column, 'i'));
  }
  assert.match(sql, /updated_by_user_id uuid references public\.app_users\(id\) on delete set null/i);
  assert.match(sql, /primary key \(project_id, provider\)/i);
  assert.match(sql, /grant select, insert, update, delete on public\.ai_project_credentials to novelos_app/i);
  assert.doesNotMatch(sql, /auth\.users|auth\.uid\s*\(|storage\./i);
});

test('SelfHosted GPT Publisher credentials preserve token, project and revocation constraints', async () => {
  const migrationPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../database/selfhosted/migrations/008_gpt_publisher_credentials.sql',
  );
  const sql = await readFile(migrationPath, 'utf8');
  assert.match(sql, /user_id uuid not null references public\.app_users\(id\) on delete cascade/i);
  assert.match(sql, /project_id uuid references public\.projects\(id\) on delete cascade/i);
  assert.match(sql, /open_id text not null unique/i);
  assert.match(sql, /token_hash text not null unique/i);
  assert.match(sql, /expires_at timestamptz not null/i);
  assert.match(sql, /check \(project_id is not null or revoked_at is not null\)/i);
  assert.match(sql, /grant select, update on public\.gpt_access_credentials to novelos_app/i);
  assert.doesNotMatch(sql, /grant .*\b(insert|delete)\b.* on public\.gpt_access_credentials/i);
  assert.doesNotMatch(sql, /auth\.users|auth\.uid\s*\(|storage\./i);
});
