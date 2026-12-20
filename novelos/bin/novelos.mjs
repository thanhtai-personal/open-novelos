#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(HERE, '..');
const REGISTRY_FILE = path.join(APP_ROOT, 'config', 'projects.json');

function fail(message) {
  console.error(`[NovelOS] ${message}`);
  process.exit(1);
}

function consumeGlobalArgs(argv) {
  const rest = [];
  let projectId = null;
  let projectRoot = null;
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--project' || token === '--project-id') {
      projectId = argv[++i] ?? fail('Thiếu giá trị cho --project.');
      continue;
    }
    if (token.startsWith('--project=')) {
      projectId = token.slice('--project='.length);
      continue;
    }
    if (token === '--project-root') {
      projectRoot = argv[++i] ?? fail('Thiếu giá trị cho --project-root.');
      continue;
    }
    if (token.startsWith('--project-root=')) {
      projectRoot = token.slice('--project-root='.length);
      continue;
    }
    rest.push(token);
  }
  return { rest, projectId, projectRoot };
}

const registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
const parsed = consumeGlobalArgs(process.argv.slice(2));
let project = null;
let resolvedRoot = null;

if (parsed.projectRoot) {
  resolvedRoot = path.resolve(process.cwd(), parsed.projectRoot);
  project = {
    id: parsed.projectId || 'external-project',
    name: parsed.projectId || path.basename(resolvedRoot),
  };
} else {
  const id = parsed.projectId || process.env.NOVEL_OS_PROJECT_ID || registry.defaultProjectId;
  project = registry.projects.find((row) => row.id === id);
  if (!project) fail(`Không tìm thấy project '${id}' trong ${REGISTRY_FILE}.`);
  resolvedRoot = path.resolve(APP_ROOT, project.root);
}

if (!fs.existsSync(path.join(resolvedRoot, '.novelos', 'config', 'novel-os.json'))) {
  fail(`Project '${project.id}' không có .novelos/config/novel-os.json tại ${resolvedRoot}.`);
}

const isSmoke = parsed.rest[0] === 'smoke';
const engineEntry = path.join(APP_ROOT, 'engine', isSmoke ? 'smoke.mjs' : 'cli.mjs');
const engineArgs = isSmoke ? parsed.rest.slice(1) : parsed.rest;
const child = spawnSync(process.execPath, [engineEntry, ...engineArgs], {
  cwd: resolvedRoot,
  env: {
    ...process.env,
    NOVEL_OS_ROOT: resolvedRoot,
    NOVEL_OS_PROJECT_ID: project.id,
    NOVEL_OS_APP_ROOT: APP_ROOT,
  },
  stdio: 'inherit',
});

if (child.error) fail(child.error.message);
process.exitCode = child.status ?? 1;
