import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';

export const RUNTIME_ROLE_SECURITY_ATTRIBUTES =
  'nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit';

export function quoteRoleIdentifier(value) {
  if (!value || value.includes('\0')) throw new Error('Invalid role identifier');
  return `\"${value.replaceAll('\"', '\"\"')}\"`;
}

export function parseMode(args = []) {
  const allowed = new Set(['--plan', '--apply']);
  const unknown = args.filter((arg) => !allowed.has(arg));
  if (unknown.length) throw new Error(`Unsupported argument: ${unknown.join(', ')}`);
  const modes = args.filter((arg) => allowed.has(arg));
  if (modes.length > 1) throw new Error('Choose only one of --plan or --apply');
  return modes[0] === '--apply' ? 'apply' : 'plan';
}

async function bootstrap() {
  const mode = parseMode(process.argv.slice(2));
  const connectionString = process.env.SELFHOSTED_ADMIN_DATABASE_URL?.trim();
  const password = process.env.NOVELOS_APP_DATABASE_PASSWORD;
  if (!connectionString) {
    throw new Error('Missing SELFHOSTED_ADMIN_DATABASE_URL (temporary database-admin connection)');
  }
  if (!password || password.length < 24) {
    throw new Error('NOVELOS_APP_DATABASE_PASSWORD must contain at least 24 characters');
  }

  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5_000,
    application_name: 'novelos-selfhosted-role-bootstrap',
  });
  try {
    const role = await pool.query(
      "select exists (select 1 from pg_roles where rolname = 'novelos_app') as exists",
    );
    const statement = await pool.query(
      `select case
         when $2::boolean then format(
           'alter role %I with login password %L ${RUNTIME_ROLE_SECURITY_ATTRIBUTES}',
           'novelos_app', $1::text
         )
         else format(
           'create role %I with login password %L ${RUNTIME_ROLE_SECURITY_ATTRIBUTES}',
           'novelos_app', $1::text
         )
       end as sql`,
      [password, role.rows[0].exists],
    );
    const memberships = await pool.query(
      `select granted.rolname
       from pg_auth_members membership
       join pg_roles granted on granted.oid = membership.roleid
       join pg_roles member on member.oid = membership.member
       where member.rolname = 'novelos_app'
       order by granted.rolname`,
    );
    const grants = [
      "select format('grant connect on database %I to %I', current_database(), 'novelos_app') as sql",
      "select format('grant usage on schema %I to %I', 'public', 'novelos_app') as sql",
    ];

    console.log(`Mode: ${mode}`);
    console.log(`Runtime role exists: ${role.rows[0].exists}`);
    console.log('Planned changes: create/update a LOGIN role with no elevated attributes; remove inherited role memberships; grant CONNECT and public-schema USAGE only.');
    console.log(`Existing role memberships to revoke: ${memberships.rows.map((row) => row.rolname).join(', ') || '(none)'}`);
    console.log('No table-wide grants, superuser privileges, RLS bypass, inherited role memberships, or public network changes are permitted.');

    if (mode === 'plan') return;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(statement.rows[0].sql);
      for (const membership of memberships.rows) {
        const quotedRole = quoteRoleIdentifier(membership.rolname);
        await client.query(`revoke ${quotedRole} from novelos_app`);
      }
      for (const grantQuery of grants) {
        const result = await client.query(grantQuery);
        await client.query(result.rows[0].sql);
      }
      await client.query("alter role novelos_app set search_path = public");
      await client.query("alter role novelos_app set statement_timeout = '30s'");
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original bootstrap failure.
      }
      throw error;
    } finally {
      client.release();
    }
    console.log('Runtime role bootstrap completed.');
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  bootstrap().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
