import { basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  getMigrationFiles,
  hashFile,
} from './database-plan.mjs';
import { resolveSelectedDatabaseUrl } from './database-target.mjs';

const mode = process.argv.includes('--plan')
  ? 'plan'
  : process.argv.includes('--verify')
    ? 'verify'
    : process.argv.some((arg) => arg.startsWith('--adopt-through='))
      ? 'adopt'
      : 'apply';

const adoptThroughArg = process.argv.find((arg) =>
  arg.startsWith('--adopt-through='),
);
const adoptThrough = adoptThroughArg?.split('=')[1]?.trim();

function requireDatabaseUrl() {
  return resolveSelectedDatabaseUrl();
}

function runPsql(databaseUrl, args, options = {}) {
  const result = spawnSync(
    'psql',
    ['--dbname', databaseUrl, ...args],
    {
      encoding: 'utf8',
      env: process.env,
      stdio: options.capture ? 'pipe' : 'inherit',
    },
  );

  if (result.error?.code === 'ENOENT') {
    throw new Error(
      'psql was not found. Install PostgreSQL client tools before running db:migrate.',
    );
  }
  if (result.status !== 0) {
    const detail = options.capture
      ? (result.stderr || result.stdout || '').trim()
      : '';
    throw new Error(
      `psql failed with exit code ${result.status}${detail ? `: ${detail}` : ''}`,
    );
  }
  return result.stdout?.trim() ?? '';
}

function scalar(databaseUrl, sql) {
  return runPsql(
    databaseUrl,
    ['--tuples-only', '--no-align', '--command', sql],
    { capture: true },
  );
}

function sqlLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function assertExistingNovelOsDatabase(databaseUrl) {
  const projects = scalar(
    databaseUrl,
    "select coalesce(to_regclass('public.projects')::text, '');",
  );
  if (!projects) {
    throw new Error(
      'NovelOS core tables were not found. db:migrate is only for an initialized database; use db:fresh:* for a brand-new database.',
    );
  }
}

function ensureHistoryTable(databaseUrl) {
  runPsql(databaseUrl, [
    '--command',
    [
      'create table if not exists public.novelos_schema_migrations (',
      '  migration_name text primary key,',
      '  checksum text not null,',
      '  applied_at timestamptz not null default now()',
      ');',
    ].join('\n'),
  ]);
}

function readApplied(databaseUrl) {
  const historyTable = scalar(
    databaseUrl,
    "select coalesce(to_regclass('public.novelos_schema_migrations')::text, '');",
  );
  if (!historyTable) return new Map();

  const output = scalar(
    databaseUrl,
    [
      "select migration_name || E'\\t' || checksum",
      'from public.novelos_schema_migrations',
      'order by migration_name;',
    ].join(' '),
  );

  const applied = new Map();
  for (const line of output.split(/\r?\n/).filter(Boolean)) {
    const [name, checksum] = line.split('\t');
    if (name && checksum) applied.set(name, checksum);
  }
  return applied;
}

function assertTrackedChecksums(files, applied) {
  for (const file of files) {
    const name = basename(file);
    const tracked = applied.get(name);
    if (!tracked) continue;
    const current = hashFile(file);
    if (tracked !== current) {
      throw new Error(
        `Migration checksum changed after apply: ${name}. Existing migrations are append-only; restore the applied file and create a new migration.`,
      );
    }
  }
}

function hasLegacyUntrackedHistory(databaseUrl, applied) {
  if (applied.size > 0) return false;

  return (
    scalar(
      databaseUrl,
      [
        'select case when',
        "  to_regclass('public.story_documents') is not null",
        "  or to_regclass('public.story_motifs') is not null",
        "then 'yes' else 'no' end;",
      ].join(' '),
    ) === 'yes'
  );
}

function buildLegacyAppliedMap(files, through = '009') {
  const applied = new Map();
  for (const file of files) {
    const name = basename(file);
    if (name.slice(0, 3) > through) continue;
    applied.set(name, hashFile(file));
  }
  return applied;
}

function assertLegacyBaselineThrough009(databaseUrl) {
  const checks = [
    [
      'reject_manual_payment',
      "exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'reject_manual_payment')",
    ],
    [
      'stories.free_chapter_count',
      "exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'stories' and column_name = 'free_chapter_count')",
    ],
    [
      'syndication_platform_progress',
      "to_regclass('public.syndication_platform_progress') is not null",
    ],
    [
      'chapter_translations',
      "to_regclass('public.chapter_translations') is not null",
    ],
    [
      'story_documents',
      "to_regclass('public.story_documents') is not null",
    ],
    [
      'story_motifs',
      "to_regclass('public.story_motifs') is not null",
    ],
    [
      'create_story_document_proposal',
      "exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_story_document_proposal')",
    ],
    [
      'approve_story_review',
      "exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'approve_story_review')",
    ],
    [
      'create_author_review_revision',
      "exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'create_author_review_revision')",
    ],
  ];

  const missing = [];
  for (const [label, expression] of checks) {
    const value = scalar(
      databaseUrl,
      `select case when ${expression} then 'yes' else 'no' end;`,
    );
    if (value !== 'yes') missing.push(label);
  }

  if (missing.length > 0) {
    throw new Error(
      `Cannot adopt migrations 001-009 because the existing database is missing expected schema markers: ${missing.join(', ')}`,
    );
  }
}

function adoptExistingHistory(databaseUrl, files) {
  const through = adoptThrough || '009';
  if (through !== '009') {
    throw new Error(
      'This project currently supports one legacy adoption point only: --adopt-through=009.',
    );
  }

  assertLegacyBaselineThrough009(databaseUrl);

  const adoptFiles = files.filter((file) => basename(file).slice(0, 3) <= through);
  if (adoptFiles.length === 0) {
    throw new Error(`No migrations found through ${through}.`);
  }

  for (const file of adoptFiles) {
    const name = basename(file);
    const checksum = hashFile(file);
    runPsql(databaseUrl, [
      '--command',
      [
        'insert into public.novelos_schema_migrations (migration_name, checksum)',
        `values (${sqlLiteral(name)}, ${sqlLiteral(checksum)})`,
        'on conflict (migration_name) do nothing;',
      ].join(' '),
    ]);
    console.log(`Adopted without execution: ${name}`);
  }

  console.log(
    'Legacy migration history adopted through 009. No old migration SQL was executed.',
  );
}

function applyMigration(databaseUrl, file) {
  const name = basename(file);
  const checksum = hashFile(file);
  const recordSql = [
    'insert into public.novelos_schema_migrations (migration_name, checksum)',
    `values (${sqlLiteral(name)}, ${sqlLiteral(checksum)});`,
  ].join(' ');

  console.log(`Applying ${name}...`);
  runPsql(databaseUrl, [
    '--set',
    'ON_ERROR_STOP=1',
    '--single-transaction',
    '--file',
    file,
    '--command',
    recordSql,
  ]);
}

function printPlan(files, applied) {
  let pending = 0;
  for (const file of files) {
    const name = basename(file);
    const status = applied.has(name) ? 'APPLIED' : 'PENDING';
    if (status === 'PENDING') pending += 1;
    console.log(`${status.padEnd(8)} ${name}`);
  }
  console.log(`Pending migrations: ${pending}`);
}

function verify(files, applied) {
  assertTrackedChecksums(files, applied);
  const pending = files.filter((file) => !applied.has(basename(file)));
  if (pending.length > 0) {
    throw new Error(
      `Database migration verification failed. Pending: ${pending
        .map((file) => basename(file))
        .join(', ')}`,
    );
  }
  console.log('NovelOS migration verification: PASS');
}

try {
  const databaseUrl = requireDatabaseUrl();
  const files = getMigrationFiles();

  assertExistingNovelOsDatabase(databaseUrl);
  if (mode === 'apply' || mode === 'adopt') ensureHistoryTable(databaseUrl);

  if (mode === 'adopt') {
    adoptExistingHistory(databaseUrl, files);
    process.exit(0);
  }

  let applied = readApplied(databaseUrl);
  assertTrackedChecksums(files, applied);

  const hasLegacyBaseline = hasLegacyUntrackedHistory(databaseUrl, applied);
  if (hasLegacyBaseline) {
    assertLegacyBaselineThrough009(databaseUrl);

    if (mode === 'apply') {
      console.log(
        'Detected legacy initialized database without migration history. Adopting 001-009 without executing them...',
      );
      adoptExistingHistory(databaseUrl, files);
      applied = readApplied(databaseUrl);
    } else if (mode === 'plan') {
      console.log(
        'Detected legacy initialized database. db:migrate will record 001-009 as already applied without executing them.',
      );
      applied = buildLegacyAppliedMap(files);
    } else if (mode === 'verify') {
      throw new Error(
        'Migration history is not initialized yet. Run npm run db:migrate once; it will adopt 001-009 without executing them, then apply pending migrations.',
      );
    }
  }

  if (mode === 'plan') {
    printPlan(files, applied);
  } else if (mode === 'verify') {
    verify(files, applied);
  } else {
    printPlan(files, applied);
    for (const file of files) {
      if (applied.has(basename(file))) continue;
      applyMigration(databaseUrl, file);
    }
    applied = readApplied(databaseUrl);
    verify(files, applied);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
