import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseMode,
  quoteRoleIdentifier,
  RUNTIME_ROLE_SECURITY_ATTRIBUTES,
} from './bootstrap-selfhosted-runtime-role.mjs';

test('runtime role bootstrap defaults to a non-mutating plan', () => {
  assert.equal(parseMode([]), 'plan');
  assert.equal(parseMode(['--plan']), 'plan');
});

test('runtime role bootstrap requires an explicit apply flag', () => {
  assert.equal(parseMode(['--apply']), 'apply');
});

test('runtime role bootstrap rejects conflicting and unknown modes', () => {
  assert.throws(() => parseMode(['--apply', '--plan']), /Choose only one/);
  assert.throws(() => parseMode(['--superuser']), /Unsupported argument/);
});

test('runtime role explicitly disables privilege escalation and RLS bypass', () => {
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /nosuperuser/);
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /nocreatedb/);
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /nocreaterole/);
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /noreplication/);
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /nobypassrls/);
  assert.match(RUNTIME_ROLE_SECURITY_ATTRIBUTES, /noinherit/);
});

test('runtime role membership cleanup safely quotes catalog role names', () => {
  assert.equal(quoteRoleIdentifier('pg_read_all_data'), '"pg_read_all_data"');
  assert.equal(quoteRoleIdentifier('role"with-quote'), '"role""with-quote"');
  assert.throws(() => quoteRoleIdentifier(''), /Invalid role identifier/);
  assert.throws(() => quoteRoleIdentifier('role\0name'), /Invalid role identifier/);
});
