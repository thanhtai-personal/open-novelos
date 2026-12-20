import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildSupabaseUsageReport, scanSupabaseUsage } from './audit-supabase-usage.mjs';

test('audit reports Supabase client, auth, storage, and SQL dependencies', () => {
  const root = mkdtempSync(join(tmpdir(), 'novelos-supabase-audit-'));
  try {
    const source = join(root, 'novelos/server/src/modules/auth');
    const database = join(root, 'novelos/server/database');
    mkdirSync(source, { recursive: true });
    mkdirSync(database, { recursive: true });
    writeFileSync(join(source, 'auth.service.ts'), [
      "const rows = await supabase.from('app_users').select('*');",
      "const profile = client.from(",
      "  'profiles',",
      ");",
      "await supabase.rpc('consume_auth_login_attempt');",
      "await client.rpc(",
      "  'refresh_profile',",
      ");",
      'await supabase.auth.signOut();',
      'await supabase.storage.from("avatars").upload("profile.png", file);',
      "await supabase.functions.invoke('send-email');",
      "supabase.channel('room').on('postgres_changes', {}, callback);",
      'const client = createClient(url, key);',
      'const target = process.env.NOVELOS_DATABASE_TARGET;',
    ].join('\n'));
    writeFileSync(join(database, 'baseline.sql'), [
      'select auth.uid();',
      'references auth.users(id);',
      'user_id uuid references public.app_users(id);',
      'select * from public.app_users;',
      "insert into storage.buckets(id) values ('avatars');",
      'alter table public.profiles enable row level security;',
      'create policy profile_read on public.profiles to authenticated;',
      'grant execute on function public.test() to service_role;',
      'security definer',
      'create extension if not exists pgcrypto;',
    ].join('\n'));

    const findings = scanSupabaseUsage(root);
    const categories = findings.map((finding) => finding.category);
    for (const category of [
      'client.from (review)', 'client.rpc (review)', 'supabase.auth',
      'supabase.storage', 'supabase.functions (review)', 'supabase.realtime (review)',
      'supabase.client', 'supabase.config',
      'sql.auth.uid', 'sql.auth.users', 'sql.app_users.foreign_key',
      'sql.app_users.direct_dependency', 'sql.storage.schema',
      'sql.rls.policy', 'sql.postgrest.roles', 'sql.security.definer',
      'sql.extension',
    ]) {
      assert.ok(categories.includes(category), 'missing ' + category);
    }
    const report = buildSupabaseUsageReport(findings);
    assert.equal(report.affectedFiles, 2);
    assert.equal(report.scannedFindings, findings.length);
    assert.deepEqual(report.clientDependencies.tables, ['app_users', 'profiles']);
    assert.deepEqual(report.clientDependencies.storageBuckets, ['avatars']);
    assert.deepEqual(report.clientDependencies.rpcs, ['consume_auth_login_attempt', 'refresh_profile']);
    assert.match(report.clientDependencies.source, /static literal calls only/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('audit ignores generated dependencies and build directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'novelos-supabase-audit-'));
  try {
    const generated = join(root, 'novelos/server/src/node_modules/example');
    mkdirSync(generated, { recursive: true });
    writeFileSync(join(generated, 'index.js'), "supabase.from('ignored')");
    assert.deepEqual(scanSupabaseUsage(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
