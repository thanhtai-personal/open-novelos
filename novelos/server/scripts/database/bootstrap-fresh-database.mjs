import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  buildFreshDatabaseBundle,
  generatedDir,
  getFreshDatabaseFiles,
  hashFile,
  migrationHistoryInsertSql,
  migrationHistoryTableSql,
} from './database-plan.mjs';
import { resolveSelectedDatabaseUrl } from './database-target.mjs';

const mode = process.argv.includes('--apply')
  ? 'apply'
  : process.argv.includes('--verify')
    ? 'verify'
    : process.argv.includes('--bundle')
      ? 'bundle'
      : 'plan';

const files = getFreshDatabaseFiles();

function printPlan() {
  console.log('NovelOS fresh database plan');
  console.log('Target: NEW / EMPTY Supabase PostgreSQL project only.');
  for (const [index, file] of files.entries()) {
    console.log(
      `${String(index + 1).padStart(2, '0')}. ${basename(file)}  sha256=${hashFile(file).slice(0, 12)}`,
    );
  }
}

function requireDatabaseUrl() {
  return resolveSelectedDatabaseUrl();
}

function runPsql(databaseUrl, args, options = {}) {
  const result = spawnSync('psql', args, {
    encoding: 'utf8',
    env: { ...process.env, PGDATABASE: databaseUrl },
    stdio: options.capture ? 'pipe' : 'inherit',
  });

  if (result.error?.code === 'ENOENT') {
    throw new Error(
      'psql was not found. Install PostgreSQL client tools, or run `npm run db:fresh:bundle` and paste the generated SQL into Supabase SQL Editor.',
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

function assertFreshTarget(databaseUrl) {
  const query = [
    "select concat_ws(',',",
    "  to_regclass('public.app_users')::text,",
    "  to_regclass('public.stories')::text,",
    "  to_regclass('public.projects')::text",
    ');',
  ].join(' ');

  const existing = runPsql(
    databaseUrl,
    ['--tuples-only', '--no-align', '--command', query],
    { capture: true },
  );

  if (existing) {
    throw new Error(
      `Refusing fresh bootstrap because target already contains NovelOS tables: ${existing}. Create a new Supabase project instead of forcing this script.`,
    );
  }
}

function verifyTarget(databaseUrl) {
  const requiredTables = [
    'app_users',
    'stories',
    'chapters',
    'chapter_translations',
    'projects',
    'story_documents',
    'story_document_versions',
    'story_entities',
    'review_items',
    'knowledge_versions',
    'story_skills',
    'story_ideas',
    'story_motifs',
    'story_artifact_decisions',
    'story_resource_feedback',
    'story_resource_events',
    'story_resource_telemetry',
    'gpt_access_credentials',
    'ai_credit_accounts',
    'ai_credit_packages',
    'ai_credit_payments',
    'ai_credit_transactions',
    'ai_platform_terms_acceptances',
    'ai_usage_events',
    'author_gpt_links',
    'story_correction_experiences',
    'skill_synthesis_runs',
    'skill_synthesis_run_experiences',
    'skill_synthesis_proposals',
  ];
  const query = [
    'select string_agg(required.name, \',\' order by required.name)',
    `from (values ${requiredTables.map((name) => `('${name}')`).join(',')}) as required(name)`,
    'where to_regclass(\'public.\' || required.name) is null;',
  ].join(' ');

  const missingTables = runPsql(
    databaseUrl,
    ['--tuples-only', '--no-align', '--command', query],
    { capture: true },
  );

  const requiredFunctions = [
    'create_story_document_proposal',
    'create_story_entity_proposal',
    'approve_story_review',
    'reject_story_review',
    'create_author_review_revision',
    'submit_story_review_decision',
    'create_project_skill_version',
    'sync_project_skill_from_author',
    'ensure_ai_credit_account',
    'accept_ai_platform_terms',
    'reserve_ai_credits',
    'settle_ai_usage',
    'confirm_ai_credit_payment',
    'reject_ai_credit_payment',
  ];
  const functionQuery = [
    'select string_agg(required.name, \',\' order by required.name)',
    `from (values ${requiredFunctions.map((name) => `('${name}')`).join(',')}) as required(name)`,
    'where not exists (',
    '  select 1 from pg_proc p',
    '  join pg_namespace n on n.oid = p.pronamespace',
    "  where n.nspname = 'public' and p.proname = required.name",
    ');',
  ].join(' ');

  const missingFunctions = runPsql(
    databaseUrl,
    ['--tuples-only', '--no-align', '--command', functionQuery],
    { capture: true },
  );

  if (missingTables || missingFunctions) {
    throw new Error(
      [
        'NovelOS database verification failed.',
        missingTables ? `Missing tables: ${missingTables}` : '',
        missingFunctions ? `Missing functions: ${missingFunctions}` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  console.log('NovelOS database verification: PASS');
}

function writeBundle() {
  mkdirSync(generatedDir, { recursive: true });
  const output = join(generatedDir, 'novelos-fresh-database.sql');
  writeFileSync(output, buildFreshDatabaseBundle(files), 'utf8');
  console.log(`Generated: ${output}`);
  console.log(
    'Use this bundle only on a NEW Supabase project. Supabase SQL Editor can execute it as one ordered script.',
  );
}

function applyFreshDatabase() {
  const databaseUrl = requireDatabaseUrl();
  assertFreshTarget(databaseUrl);
  printPlan();

  for (const [index, file] of files.entries()) {
    console.log(`\nApplying ${basename(file)}...`);
    const args = [
      '--set',
      'ON_ERROR_STOP=1',
      '--single-transaction',
      '--file',
      file,
    ];

    if (index === 0) {
      args.push('--command', migrationHistoryTableSql());
    } else {
      args.push('--command', migrationHistoryInsertSql(file));
    }

    runPsql(databaseUrl, args);
  }

  verifyTarget(databaseUrl);
}

try {
  if (mode === 'plan') {
    printPlan();
  } else if (mode === 'bundle') {
    printPlan();
    writeBundle();
  } else if (mode === 'verify') {
    verifyTarget(requireDatabaseUrl());
  } else {
    applyFreshDatabase();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
