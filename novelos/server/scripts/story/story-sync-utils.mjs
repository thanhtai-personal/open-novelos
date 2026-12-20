import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSelectedStorySupabase } from '../database/database-target.mjs';

export { classifyStoryPath } from './story-markdown-classifier.mjs';

export const STORY_SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(STORY_SCRIPT_DIR, '../..');
export const PROJECT_REGISTRY_PATH = path.resolve(
  SERVER_ROOT,
  '../config/projects.json',
);
export const DEFAULT_PROJECT_ROOT = null;

export function isMainModule(importMetaUrl, argvEntry = process.argv[1]) {
  if (!argvEntry) return false;
  return path.resolve(argvEntry) === fileURLToPath(importMetaUrl);
}

export function loadStoryScriptEnv() {
  // All server-side scripts share server/.env. Existing process variables
  // (for example Docker/Vercel-injected values) retain precedence.
  applyEnvFile(path.join(SERVER_ROOT, '.env'));
}

export function parseCommonArgs(argv, registryPath = PROJECT_REGISTRY_PATH) {
  const registry = readProjectRegistry(registryPath);
  const options = {
    dryRun: false,
    projectRoot: null,
    projectSlug: null,
    projectName: null,
    projectId: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }
    if (arg === '--project-root') {
      options.projectRoot = path.resolve(argv[index + 1]);
      index += 1;
      continue;
    }
    if (arg === '--project-slug') {
      options.projectSlug = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg === '--project-name') {
      options.projectName = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg === '--project-id') {
      options.projectId = argv[index + 1];
      index += 1;
    }
  }
  const selectedProject = registry?.projects?.find(
    (project) => project.id === options.projectId,
  );
  if (selectedProject) {
    if (!options.projectRoot) {
      options.projectRoot = selectedProject.root
        ? path.resolve(path.dirname(registryPath), '..', selectedProject.root)
        : null;
    }
    if (!options.projectSlug) options.projectSlug = selectedProject.id || null;
    if (!options.projectName) options.projectName = selectedProject.name || null;
  }
  return options;
}

export function resolveStoryProject(projectId, registryPath = PROJECT_REGISTRY_PATH) {
  const registry = readProjectRegistry(registryPath);
  const project = registry?.projects?.find(
    (entry) => entry.id === projectId,
  );
  if (!project) return { projectRoot: null, projectSlug: null, projectName: null };
  return {
    projectRoot: project.root
      ? path.resolve(path.dirname(registryPath), '..', project.root)
      : null,
    projectSlug: project.id || null,
    projectName: project.name || null,
  };
}

export function resolveDefaultStoryProject(registryPath = PROJECT_REGISTRY_PATH) {
  const registry = readProjectRegistry(registryPath);
  return resolveStoryProject(registry?.defaultProjectId ?? null, registryPath);
}

export function requireStoryProjectRoot(options) {
  if (!options?.projectRoot) {
    throw new Error(
      'STORY_PROJECT_CONFIG_REQUIRED: pass --project-root or --project-id for a project in novelos/config/projects.json',
    );
  }
  return options.projectRoot;
}

export function walkMarkdown(root) {
  if (!fs.existsSync(root)) return [];
  const files = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(absolute);
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
        files.push(absolute);
      }
    }
  }
  return files.sort();
}

export function toSourceRef(projectRoot, absolutePath) {
  return path.relative(projectRoot, absolutePath).split(path.sep).join('/');
}

export function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function slugify(value) {
  return String(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
}

export function headingTitle(content, fallback) {
  const match = content.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() || fallback;
}

export function boldField(content, label) {
  const pattern = new RegExp(
    `\\*\\*${escapeRegExp(label)}:\\*\\*\\s*(?:\`([^\`]+)\`|([^\\n]+))`,
    'i',
  );
  const match = content.match(pattern);
  return (match?.[1] || match?.[2] || '').trim();
}

export function commaList(value) {
  return String(value || '')
    .split(/[,;]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function frontmatter(content) {
  if (!content.startsWith('---\n')) return {};
  const end = content.indexOf('\n---', 4);
  if (end < 0) return {};
  const result = {};
  for (const line of content.slice(4, end).split(/\r?\n/)) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (match) result[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return result;
}

export function stripFrontmatter(content) {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---', 4);
  return end >= 0 ? content.slice(end + 4).replace(/^\s+/, '') : content;
}

export async function createSupabaseClient() {
  // The API serves all application data from SelfHosted PostgreSQL, so resources
  // synced for it must be written there. Needs `npm run build` (uses dist).
  const selfhostedUrl = process.env.SELFHOSTED_ADMIN_DATABASE_URL?.trim();
  if (selfhostedUrl) {
    const { Pool } = await import('pg');
    let PostgrestCompatClient;
    try {
      ({ PostgrestCompatClient } = await import(
        '../../dist/common/postgres/postgrest-compat.client.js'
      ));
    } catch (error) {
      throw new Error(
        `Cannot load the SelfHosted client (run "npm run build" in novelos/server first): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return new PostgrestCompatClient(
      new Pool({
        connectionString: selfhostedUrl,
        max: 2,
        idleTimeoutMillis: 1000,
        application_name: 'novelos-story-sync',
      }),
    );
  }
  const { url, serviceRoleKey } = resolveSelectedStorySupabase();
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export async function ensureProject(client, options) {
  const select = 'id,slug,name,active_knowledge_version,owner_user_id';

  if (options.projectId) {
    const byId = await client
      .from('projects')
      .select(select)
      .eq('id', options.projectId)
      .maybeSingle();
    if (byId.error) throw new Error(byId.error.message);
    if (!byId.data) {
      throw new Error(`Story project id not found: ${options.projectId}`);
    }
    return byId.data;
  }

  if (!options.projectSlug || !options.projectName) {
    throw new Error(
      'STORY_PROJECT_CONFIG_REQUIRED: pass --project-slug and --project-name or --project-id for a project in novelos/config/projects.json',
    );
  }

  const existing = await client
    .from('projects')
    .select(select)
    .eq('slug', options.projectSlug)
    .limit(2);
  if (existing.error) throw new Error(existing.error.message);

  const matches = existing.data ?? [];
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error(
      `Multiple projects use slug "${options.projectSlug}". Set STORY_PROJECT_ID or pass --project-id.`,
    );
  }

  const inserted = await client
    .from('projects')
    .insert({
      slug: options.projectSlug,
      name: options.projectName,
      status: 'ACTIVE',
      owner_user_id: null,
    })
    .select(select)
    .single();
  if (inserted.error) throw new Error(inserted.error.message);
  return inserted.data;
}

export function mapIdeaStatus(status) {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'ADOPTED') return 'USED';
  if (normalized === 'CANDIDATE') return 'CONSIDERED';
  if (normalized === 'PARKED') return 'ARCHIVED';
  if (normalized === 'REJECTED') return 'REJECTED';
  return 'INBOX';
}

function applyEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/u)) {
    const parsed = parseEnvLine(line);
    if (!parsed) continue;
    const [key, value] = parsed;
    if (['STORY_PROJECT_ROOT', 'STORY_PROJECT_SLUG', 'STORY_PROJECT_NAME'].includes(key)) continue;
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function readProjectRegistry(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function parseEnvLine(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const normalized = trimmed.startsWith('export ')
    ? trimmed.slice('export '.length).trimStart()
    : trimmed;
  const delimiterIndex = normalized.indexOf('=');
  if (delimiterIndex <= 0) return null;
  const key = normalized.slice(0, delimiterIndex).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;
  let value = normalized.slice(delimiterIndex + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return [key, value];
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
