import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveSelfHostedAdminDatabaseUrl,
  resolveSelfHostedDatabaseUrl,
  resolveSelectedDatabaseUrl,
  resolveSelectedStorySupabase,
  selectedDatabaseUrl,
} from './database-target.mjs';

test('database tools choose the secondary connection and Supabase project together', () => {
  const env = {
    NOVELOS_DATABASE_TARGET: 'secondary', DATABASE_URL: 'postgres://primary',
    DATABASE_URL_SECONDARY: 'postgres://secondary',
    SUPABASE_URL: 'https://primary.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'primary-key',
    SUPABASE_URL_SECONDARY: 'https://secondary.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY_SECONDARY: 'secondary-key',
  };
  assert.equal(resolveSelectedDatabaseUrl(env), 'postgres://secondary');
  assert.deepEqual(resolveSelectedStorySupabase(env), {
    url: 'https://secondary.supabase.co', serviceRoleKey: 'secondary-key',
  });
});

test('secondary selection never falls back to primary connections', () => {
  const env = { NOVELOS_DATABASE_TARGET: 'secondary', DATABASE_URL: 'postgres://primary',
    SUPABASE_URL: 'https://primary.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'primary-key' };
  assert.throws(() => resolveSelectedDatabaseUrl(env), /DATABASE_URL_SECONDARY/);
  assert.throws(() => selectedDatabaseUrl(env), /DATABASE_URL_SECONDARY/);
  assert.throws(() => resolveSelectedStorySupabase(env), /SECONDARY/);
});

test('primary story tools accept the existing VITE_SUPABASE_URL alias', () => {
  assert.deepEqual(resolveSelectedStorySupabase({
    VITE_SUPABASE_URL: 'https://primary.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'primary-key',
  }), { url: 'https://primary.supabase.co', serviceRoleKey: 'primary-key' });
});

test('SelfHosted migration resolver requires a separate DBA connection', () => {
  assert.equal(
    resolveSelfHostedAdminDatabaseUrl({
      SELFHOSTED_ADMIN_DATABASE_URL: 'postgresql://dba:secret@postgres:5432/novelos',
      SELFHOSTED_DATABASE_URL: 'postgresql://novelos_app:secret@postgres:5432/novelos',
    }),
    'postgresql://dba:secret@postgres:5432/novelos',
  );
  assert.throws(
    () => resolveSelfHostedAdminDatabaseUrl({
      SELFHOSTED_DATABASE_URL: 'postgresql://novelos_app:secret@postgres:5432/novelos',
    }),
    /SELFHOSTED_ADMIN_DATABASE_URL is required/,
  );
  assert.throws(
    () => resolveSelfHostedAdminDatabaseUrl({
      SELFHOSTED_ADMIN_DATABASE_URL: 'postgres://dba:author@example.com:5432/postgres',
    }),
    /not Supabase/,
  );
});

test('SelfHosted database resolver accepts a PostgreSQL host and rejects Supabase targets', () => {
  assert.equal(
    resolveSelfHostedDatabaseUrl({
      SELFHOSTED_DATABASE_URL: 'postgresql://novelos_app:secret@postgres:5432/novelos',
    }),
    'postgresql://novelos_app:secret@postgres:5432/novelos',
  );
  assert.throws(
    () => resolveSelfHostedDatabaseUrl({
      SELFHOSTED_DATABASE_URL: 'postgres://user:author@example.com:5432/postgres',
    }),
    /not Supabase/,
  );
  assert.throws(
    () => resolveSelfHostedDatabaseUrl({ SELFHOSTED_DATABASE_URL: 'https://db.example/novelos' }),
    /postgres/,
  );
});
