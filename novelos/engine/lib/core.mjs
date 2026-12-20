import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = process.env.NOVEL_OS_ROOT ? path.resolve(process.env.NOVEL_OS_ROOT) : path.resolve(__dirname, '../../..');
export const RUNTIME = path.join(ROOT, '.novelos');
export const CONFIG_PATH = path.join(RUNTIME, 'config', 'novel-os.json');
export const APP_ROOT = process.env.NOVEL_OS_APP_ROOT ? path.resolve(process.env.NOVEL_OS_APP_ROOT) : null;
export const GLOBAL_SKILLS_ROOT = APP_ROOT ? path.join(APP_ROOT, 'skills') : null;
export const USER_SKILLS_ROOT = APP_ROOT ? path.join(APP_ROOT, 'user-skills') : null;
export const CHAPTER_RE = /^chapter-\d{4,}$/;
export const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.json', '.yaml', '.yml', '.ts', '.tsx', '.js', '.mjs']);

export function nowIso() { return new Date().toISOString(); }
export function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
export async function fileHash(file) { return sha256(await fsp.readFile(file)); }
export function rel(file) { return path.relative(ROOT, file).split(path.sep).join('/'); }

export async function loadConfig() {
  return JSON.parse(await fsp.readFile(CONFIG_PATH, 'utf8'));
}

export function normalizedSourceRoot(value) {
  return String(value ?? '').replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/+$/, '');
}

export function sourcePathIsExcluded(relative, config) {
  const normalized = normalizedSourceRoot(relative);
  const configured = [
    ...(config.excludedSourceRoots ?? []),
    ...(config.storyRuntime?.excludedSourceRoots ?? [])
  ];
  return configured.some((root) => {
    const target = normalizedSourceRoot(root);
    return target && (normalized === target || normalized.startsWith(`${target}/`));
  });
}

export function parseArgs(argv) {
  const result = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) { result._.push(token); continue; }
    const [rawKey, inline] = token.slice(2).split('=', 2);
    const key = rawKey.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (inline !== undefined) { result[key] = inline; continue; }
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      if (result[key] === undefined) result[key] = next;
      else result[key] = Array.isArray(result[key]) ? [...result[key], next] : [result[key], next];
      i += 1;
    } else result[key] = true;
  }
  return result;
}

export function printJson(value) { process.stdout.write(`${JSON.stringify(value, null, 2)}\n`); }
export function fail(message, code = 'NOVEL_OS_ERROR', details = undefined) {
  const error = new Error(message); error.code = code; error.details = details; throw error;
}

export function safeResolve(input, { mustExist = false, allowRuntime = true } = {}) {
  const normalized = String(input ?? '').replaceAll('\\', '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('\0')) fail('Đường dẫn trống hoặc không hợp lệ.', 'INVALID_PATH');
  const candidate = path.resolve(ROOT, normalized);
  const rootWithSep = `${ROOT}${path.sep}`;
  if (candidate !== ROOT && !candidate.startsWith(rootWithSep)) fail(`Đường dẫn nằm ngoài repository: ${input}`, 'PATH_OUTSIDE_REPO');
  if (!allowRuntime && candidate.startsWith(`${RUNTIME}${path.sep}`)) fail(`Không cho phép đường dẫn runtime: ${input}`, 'RUNTIME_PATH_FORBIDDEN');
  if (mustExist && !fs.existsSync(candidate)) fail(`Không tìm thấy file: ${normalized}`, 'FILE_NOT_FOUND');
  const segments = path.relative(ROOT, candidate).split(path.sep).filter(Boolean);
  let cursor = ROOT;
  for (const segment of segments) {
    cursor = path.join(cursor, segment);
    if (fs.existsSync(cursor) && fs.lstatSync(cursor).isSymbolicLink()) {
      const real = fs.realpathSync(cursor);
      if (real !== ROOT && !real.startsWith(rootWithSep)) fail(`Symlink thoát khỏi repository: ${normalized}`, 'SYMLINK_ESCAPE');
    }
  }
  return candidate;
}

export function storySourcePath(file) {
  if (GLOBAL_SKILLS_ROOT) {
    const relativeGlobal = path.relative(GLOBAL_SKILLS_ROOT, file);
    if (relativeGlobal && !relativeGlobal.startsWith('..') && !path.isAbsolute(relativeGlobal)) {
      return `@novelos/skills/${relativeGlobal.split(path.sep).join('/')}`;
    }
    if (relativeGlobal === '') return '@novelos/skills';
  }
  if (USER_SKILLS_ROOT) {
    const relativeUser = path.relative(USER_SKILLS_ROOT, file);
    if (relativeUser && !relativeUser.startsWith('..') && !path.isAbsolute(relativeUser)) {
      return `@novelos/user-skills/${relativeUser.split(path.sep).join('/')}`;
    }
    if (relativeUser === '') return '@novelos/user-skills';
  }
  return rel(file);
}

export function resolveStorySourcePath(source, { mustExist = false } = {}) {
  const normalized = String(source ?? '').replaceAll('\\', '/');
  let candidate;
  let virtualRoot = null;
  if (normalized.startsWith('@novelos/skills/')) {
    if (!GLOBAL_SKILLS_ROOT) fail('NOVEL_OS_APP_ROOT chưa được cấu hình; không thể resolve global NovelOS skill.', 'APP_ROOT_REQUIRED');
    virtualRoot = GLOBAL_SKILLS_ROOT;
    candidate = path.resolve(virtualRoot, normalized.slice('@novelos/skills/'.length));
  } else if (normalized.startsWith('@novelos/user-skills/')) {
    if (!USER_SKILLS_ROOT) fail('NOVEL_OS_APP_ROOT chưa được cấu hình; không thể resolve user skill.', 'APP_ROOT_REQUIRED');
    virtualRoot = USER_SKILLS_ROOT;
    candidate = path.resolve(virtualRoot, normalized.slice('@novelos/user-skills/'.length));
  } else {
    return safeResolve(normalized, { mustExist });
  }
  const rootWithSep = `${virtualRoot}${path.sep}`;
  if (candidate !== virtualRoot && !candidate.startsWith(rootWithSep)) fail(`Virtual source path không hợp lệ: ${source}`, 'PATH_OUTSIDE_SOURCE_ROOT');
  if (mustExist && !fs.existsSync(candidate)) fail(`Không tìm thấy file: ${normalized}`, 'FILE_NOT_FOUND');
  return candidate;
}

export async function ensureDir(dir) { await fsp.mkdir(dir, { recursive: true }); }
export async function atomicWrite(file, content) {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, content, 'utf8');
  await fsp.rename(tmp, file);
}
export async function writeJson(file, value) { await atomicWrite(file, `${JSON.stringify(value, null, 2)}\n`); }
export async function readJson(file) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); }
  catch (error) { fail(`JSON không hợp lệ: ${rel(file)} — ${error.message}`, 'INVALID_JSON'); }
}

export async function walkFiles(start, options = {}) {
  const { extensions = null, ignore = [] } = options;
  const output = [];
  if (!fs.existsSync(start)) return output;
  const stack = [start];
  while (stack.length) {
    const current = stack.pop();
    const entries = await fsp.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      const relative = rel(full);
      if (ignore.some((pattern) => relative === pattern || relative.startsWith(`${pattern}/`))) continue;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) stack.push(full);
      else if (!extensions || extensions.has(path.extname(entry.name).toLowerCase())) output.push(full);
    }
  }
  return output.sort((a, b) => rel(a).localeCompare(rel(b), 'vi'));
}

export function storySourceInputs(config) {
  const defaults = ['canon','characters','ideas','writing-profile','research','skills','README.md','AGENTS.md'];
  const roots = new Set([
    ...(config.authorityRoots ?? []),
    ...((config.storyGraph?.sourceRoots?.length ? config.storyGraph.sourceRoots : defaults)),
    ...(config.chapterRoots ?? []),
    'story-graph'
  ].map(normalizedSourceRoot).filter(Boolean));
  return [...roots];
}

export async function collectStorySourceFiles(config) {
  const files = [];
  for (const input of storySourceInputs(config)) {
    const abs = safeResolve(input);
    if (!fs.existsSync(abs)) continue;
    const stat = await fsp.stat(abs);
    if (stat.isFile()) files.push(abs);
    else files.push(...await walkFiles(abs, {
      extensions:input === 'story-graph' ? new Set(['.json']) : new Set(['.md','.txt'])
    }));
  }
  if (GLOBAL_SKILLS_ROOT && fs.existsSync(GLOBAL_SKILLS_ROOT)) {
    files.push(...await walkFiles(GLOBAL_SKILLS_ROOT, { extensions:new Set(['.md','.txt']) }));
  }
  if (USER_SKILLS_ROOT && fs.existsSync(USER_SKILLS_ROOT)) {
    files.push(...await walkFiles(USER_SKILLS_ROOT, { extensions:new Set(['.md','.txt']) }));
  }
  return [...new Set(files)]
    .filter((file) => {
      const relative = storySourcePath(file);
      if (relative.startsWith('@novelos/skills/') || relative.startsWith('@novelos/user-skills/')) return true;
      return !relative.startsWith('.novelos/') && !sourcePathIsExcluded(relative, config);
    })
    .sort((a,b)=>storySourcePath(a).localeCompare(storySourcePath(b),'vi'));
}

export function stripMarkdown(text) {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]+)`/g, '$1').replace(/!?(\[[^\]]*\])\([^)]*\)/g, '$1').replace(/[#>*_~|-]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function headings(text) {
  return text.split(/\r?\n/).map((line) => line.match(/^(#{1,6})\s+(.+?)\s*#*$/)).filter(Boolean).map((m) => ({ level: m[1].length, text: m[2].trim() }));
}
export function titleFrom(text, fallback) { return headings(text)[0]?.text ?? fallback; }
export function tokenize(value) {
  return [...new Set(String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9\p{L}]+/u).filter((x) => x.length > 1))];
}
export function sourceCategory(relative) {
  if (relative === 'AGENTS.md' || relative === 'README.md' || relative === 'skills/SKILL.md' || relative === 'canon/README.md'
    || relative === 'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md' || relative === 'master-promp.md'
    || relative.startsWith('.agents/skills/') || relative.startsWith('@novelos/skills/project-source-management/')) return 'rule';
  if (relative.startsWith('canon/')) return 'canon';
  if (relative.startsWith('characters/')) return 'character';
  if (relative.startsWith('ideas/')) return 'idea';
  if (relative.startsWith('writing-profile/')) return 'writing-profile';
  if (relative.startsWith('manuscript/') || relative.includes('/chapters/') || relative.includes('_chapters/')) return 'chapter';
  if (relative.startsWith('reports/')) return 'historical-report';
  return 'supporting';
}
export function authorityLevel(category) {
  return ({ rule: 100, canon: 90, character: 80, 'writing-profile': 70, chapter: 60, governance: 58, 'writing-rule': 56, 'writing-craft': 52, 'writing-genre': 52, 'writing-rubric': 52, style: 50, idea: 45, supporting: 40, 'historical-report': 20 })[category] ?? 10;
}

export async function buildIndex({ force = false, sourceFiles = null, skillCatalog = null } = {}) {
  const outputFile = path.join(RUNTIME, 'indexes', 'source-index.json');
  const config = await loadConfig();
  const unique = sourceFiles ?? await collectStorySourceFiles(config);
  const skillsByPath = new Map((skillCatalog?.entries ?? []).map((row) => [row.entrypoint, row]));
  const entries = [];
  for (const file of unique) {
    const stat = await fsp.stat(file);
    const relative = storySourcePath(file);
    const skill = skillsByPath.get(relative);
    if (skill) {
      const category = skill.category ?? 'supporting';
      entries.push({
        path: relative,
        title: skill.name,
        headings: [{ level: 1, text: skill.name }],
        aliases: [],
        keywords: [...new Set([...(skill.keywords ?? []), ...tokenize(`${skill.name} ${skill.description} ${skill.entrypoint}`)])].slice(0, 120),
        category,
        authorityLevel: authorityLevel(category),
        modifiedAt: stat.mtime.toISOString(),
        size: stat.size,
        hash: skill.sourceHash,
        catalogOnly: true,
      });
      continue;
    }
    const content = await fsp.readFile(file, 'utf8');
    const category = sourceCategory(relative);
    const hs = headings(content);
    const aliases = [...content.matchAll(/(?:bí danh|alias|tên khác)\s*[:：]\s*([^\n]+)/giu)].flatMap((m) => m[1].split(/[,;/]/).map((x) => x.trim())).filter(Boolean).slice(0, 20);
    entries.push({ path: relative, title: titleFrom(content, path.basename(file)), headings: hs.slice(0, 80), aliases, keywords: tokenize(`${relative} ${hs.map((h) => h.text).join(' ')} ${aliases.join(' ')}`).slice(0, 120), category, authorityLevel: authorityLevel(category), modifiedAt: stat.mtime.toISOString(), size: stat.size, hash: sha256(content) });
  }
  const index = { schemaVersion: '1.0', generatedAt: nowIso(), root: '.', count: entries.length, entries };
  await writeJson(outputFile, index);
  const entityIndex = deriveEntityIndex(entries);
  await writeJson(path.join(RUNTIME, 'indexes', 'entity-index.json'), entityIndex);
  await writeJson(path.join(RUNTIME, 'indexes', 'reference-graph.json'), deriveReferenceGraph(entries));
  return index;
}

function deriveEntityIndex(entries) {
  const entities = new Map();
  for (const entry of entries) {
    const candidates = [entry.title, ...entry.aliases, ...entry.headings.filter((h) => h.level <= 2).map((h) => h.text)];
    for (const name of candidates) {
      const clean = String(name).replace(/^\d+[._ -]*/, '').trim();
      if (clean.length < 3 || clean.length > 100) continue;
      const key = clean.toLocaleLowerCase('vi');
      const current = entities.get(key) ?? { name: clean, aliases: [], sources: [], categories: [] };
      if (!current.sources.includes(entry.path)) current.sources.push(entry.path);
      if (!current.categories.includes(entry.category)) current.categories.push(entry.category);
      entities.set(key, current);
    }
  }
  return { schemaVersion: '1.0', generatedAt: nowIso(), entities: [...entities.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi')) };
}
function deriveReferenceGraph(entries) {
  const byName = new Map(entries.map((e) => [path.basename(e.path), e.path]));
  const edges = [];
  for (const entry of entries) {
    for (const heading of entry.headings) {
      for (const [base, target] of byName) if (heading.text.includes(base) && target !== entry.path) edges.push({ from: entry.path, to: target, kind: 'heading-reference' });
    }
  }
  return { schemaVersion: '1.0', generatedAt: nowIso(), edges: edges.slice(0, 5000) };
}

export async function getIndex() {
  const file = path.join(RUNTIME, 'indexes', 'source-index.json');
  if (!fs.existsSync(file)) return buildIndex();
  return readJson(file);
}

export async function searchIndex(query, { limit = 20 } = {}) {
  const index = await getIndex();
  const tokens = tokenize(query);
  const scored = index.entries.map((entry) => {
    const pathText = tokenize(entry.path);
    const titleText = tokenize(entry.title);
    const headingText = tokenize(entry.headings.map((h) => h.text).join(' '));
    const keywordSet = new Set(entry.keywords);
    let score = entry.authorityLevel / 100;
    for (const token of tokens) {
      if (titleText.includes(token)) score += 8;
      if (pathText.includes(token)) score += 6;
      if (headingText.includes(token)) score += 4;
      if (keywordSet.has(token)) score += 2;
    }
    return { ...entry, score };
  }).filter((entry) => tokens.length === 0 || entry.score > entry.authorityLevel / 100).sort((a, b) => b.score - a.score || b.authorityLevel - a.authorityLevel).slice(0, limit);
  const results = [];
  for (const entry of scored) {
    const file = resolveStorySourcePath(entry.path, { mustExist: true });
    const content = await fsp.readFile(file, 'utf8');
    const lines = content.split(/\r?\n/);
    let line = 0;
    for (let i = 0; i < lines.length; i += 1) if (tokens.some((t) => tokenize(lines[i]).includes(t))) { line = i; break; }
    const snippet = stripMarkdown(lines.slice(Math.max(0, line - 2), line + 4).join(' ')).slice(0, 500);
    results.push({ path: entry.path, title: entry.title, category: entry.category, authorityLevel: entry.authorityLevel, score: Number(entry.score.toFixed(2)), line: line + 1, snippet });
  }
  return results;
}

export async function createContext(args) {
  const taskType = args.task ?? args.taskType ?? 'audit_conflict';
  const chapterId = args.chapter ?? args.chapterId ?? null;
  if (chapterId && !CHAPTER_RE.test(chapterId)) fail(`Chapter ID không hợp lệ: ${chapterId}`, 'INVALID_CHAPTER_ID');
  const query = args.query ?? [chapterId, taskType].filter(Boolean).join(' ');
  const searchResults = await searchIndex(query, { limit: Number(args.limit ?? 20) });
  const mandatory = ['README.md', 'AGENTS.md', 'skills/SKILL.md', 'canon/README.md', 'canon/INDEX_TRA_CUU_SOURCE.md'].filter((p) => fs.existsSync(safeResolve(p)));
  const sources = [...new Set([...mandatory, ...searchResults.map((x) => x.path)])];
  const sourceHashes = {};
  for (const source of sources) sourceHashes[source] = await fileHash(resolveStorySourcePath(source, { mustExist: true }));
  const id = chapterId ? `context-${chapterId}` : `context-${Date.now()}`;
  const knowledgeVersion=sha256(Object.entries(sourceHashes).sort(([left],[right])=>left.localeCompare(right,'vi')).map(([source,hash])=>`${source}:${hash}`).join('\n')).slice(0,20);
  const context = { schemaVersion: '1.1', id, taskType, chapterId, goal: args.goal ?? query, scope: searchResults.map((x) => x.path), authoritySources: sources.filter((p) => ['README.md', 'AGENTS.md', 'skills/SKILL.md', 'canon/README.md', 'canon/INDEX_TRA_CUU_SOURCE.md'].includes(p) || p.startsWith('canon/')), supportingSources: sources.filter((p) => !p.startsWith('canon/') && !mandatory.includes(p)), requiredFacts: [], unknowns: [], risks: [], allowedWrites: allowedWritesFor(taskType), forbiddenWrites: ['canon/** trừ patch đã được duyệt', 'chương public trừ yêu cầu rõ'], sourceHashes, sourceHash:knowledgeVersion, knowledgeVersion, createdAt: nowIso(), stale: false };
  const stem = chapterId ?? id.replace(/^context-/, 'task-');
  const jsonFile = path.join(RUNTIME, 'contexts', `${stem}-context.json`);
  const mdFile = path.join(RUNTIME, 'contexts', `${stem}-context.md`);
  await writeJson(jsonFile, context);
  const md = `# Context Package — ${stem}\n\n## Task\n- Task type: \`${taskType}\`\n- Mục tiêu: ${context.goal}\n- Phạm vi: ${chapterId ?? 'theo query'}\n\n## Source authority\n${context.authoritySources.map((x) => `- \`${x}\``).join('\n')}\n\n## Nguồn đối chiếu\n${context.supportingSources.map((x) => `- \`${x}\``).join('\n') || '- Chưa có'}\n\n## Dữ kiện bắt buộc giữ\n- Điền sau khi Codex đọc source gốc.\n\n## Dữ kiện chưa xác định\n- Chưa có; phải cập nhật nếu phát hiện khoảng trống.\n\n## Rủi ro\n- Context tự động chỉ dùng truy xuất, không thay source gốc.\n\n## File được phép sửa\n${context.allowedWrites.map((x) => `- \`${x}\``).join('\n')}\n\n## File không được phép sửa\n${context.forbiddenWrites.map((x) => `- ${x}`).join('\n')}\n\n## Manifest\n${searchResults.map((x) => `- \`${x.path}\` — điểm ${x.score}; ${x.snippet}`).join('\n')}\n`;
  await atomicWrite(mdFile, md);
  await writeJson(path.join(RUNTIME, 'cache', `${stem}-context-manifest.json`), { schemaVersion: '1.0', createdAt: context.createdAt, taskType, query, selectedSources: sources, sourceHashes, searchResults });
  return { context, files: [rel(jsonFile), rel(mdFile)] };
}
function allowedWritesFor(taskType) {
  return ({ write_chapter: ['.novelos/drafts/'], rewrite_outline: ['.novelos/plans/'], audit_conflict: ['.novelos/audits/', '.novelos/reports/'], character_lookup: ['.novelos/reports/'], faction_lookup: ['.novelos/reports/'] })[taskType] ?? ['.novelos/reports/'];
}

export async function checkStale(artifact) {
  const data = typeof artifact === 'string' ? await readJson(safeResolve(artifact, { mustExist: true })) : artifact;
  const changes = [];
  for (const [source, expected] of Object.entries(data.sourceHashes ?? {})) {
    const file = resolveStorySourcePath(source);
    if (!fs.existsSync(file)) changes.push({ source, reason: 'missing' });
    else {
      const actual = await fileHash(file);
      if (actual !== expected) changes.push({ source, reason: 'hash_changed', expected, actual });
    }
  }
  return { stale: changes.length > 0, changes };
}

export function validateObject(type, value) {
  const errors = [];
  const req = (key, kind) => {
    if (value[key] === undefined || value[key] === null || value[key] === '') errors.push(`${key}: bắt buộc`);
    else if (kind && typeof value[key] !== kind) errors.push(`${key}: phải là ${kind}`);
  };
  req('schemaVersion', 'string');
  if (type === 'plan') {
    req('chapterId', 'string'); req('goal', 'string');
    for (const key of ['startingState','endingState','requiredBeats','optionalBeats','forbiddenChanges','characters','locations','items','knowledgeConstraints','foreshadowingOpen','foreshadowingPayoff','canonSources','unknowns','risks']) if (!Array.isArray(value[key])) errors.push(`${key}: phải là array`);
    if (value.chapterId && !CHAPTER_RE.test(value.chapterId)) errors.push('chapterId: sai định dạng');
    if (Array.isArray(value.canonSources) && value.canonSources.length === 0) errors.push('canonSources: không được rỗng');
  } else if (type === 'audit') {
    req('findings'); if (!Array.isArray(value.findings)) errors.push('findings: phải là array');
    for (const finding of value.findings ?? []) if (!['critical','major','minor','note'].includes(finding.severity)) errors.push(`${finding.id ?? 'finding'}: severity không hợp lệ`);
  } else if (type === 'patch') {
    req('id','string'); req('status','string'); req('targetFile','string'); req('targetHash','string');
    if (!['pending','approved','rejected','applied'].includes(value.status)) errors.push('status: không hợp lệ');
  } else if (type === 'job') {
    req('id','string'); req('type','string'); req('status','string'); req('skill','string'); req('prompt','string');
  } else if (type === 'context') {
    req('id','string'); req('taskType','string'); req('sourceHash','string'); req('knowledgeVersion','string'); if (!value.sourceHashes || typeof value.sourceHashes !== 'object') errors.push('sourceHashes: bắt buộc');
  }
  return errors;
}

export async function validateFile(fileArg, explicitType = null) {
  const file = safeResolve(fileArg, { mustExist: true });
  const value = await readJson(file);
  const name = path.basename(file).toLowerCase();
  const type = explicitType ?? (name.includes('plan') ? 'plan' : name.includes('audit') ? 'audit' : name.includes('patch') ? 'patch' : name.includes('job') ? 'job' : name.includes('context') ? 'context' : null);
  if (!type) fail('Không xác định được loại schema; dùng --type.', 'UNKNOWN_SCHEMA');
  const errors = validateObject(type, value);
  if (type === 'plan') {
    for (const source of value.canonSources ?? []) if (!fs.existsSync(resolveStorySourcePath(source))) errors.push(`canonSources không tồn tại: ${source}`);
  }
  return { valid: errors.length === 0, type, file: rel(file), errors };
}

export async function deterministicAudit() {
  const findings = [];
  const runtimeFiles = await walkFiles(RUNTIME, { extensions: new Set(['.json', '.md', '.patch']) });
  const activeTaskFile = path.join(RUNTIME, 'runtime', 'active-task.json');
  let auditedTaskId = null;
  if (fs.existsSync(activeTaskFile)) {
    try {
      const activeTask = await readJson(activeTaskFile);
      if (!['settled', 'stale'].includes(String(activeTask?.status ?? ''))) auditedTaskId = String(activeTask?.taskId ?? '') || null;
    } catch {
      // The malformed active-task file is still inspected by the main loop.
    }
  }
  const seenChapterPlan = new Map();
  const draftVersions = new Map();
  for (const file of runtimeFiles) {
    const relative = rel(file);
    const taskMatch = relative.match(/^\.novelos\/runtime\/tasks\/([^/]+)\//);
    // A task folder is an execution record, not current story authority. Audit
    // only the live task; settled, stale and abandoned task artifacts must not
    // keep later work permanently red.
    if (taskMatch && taskMatch[1] !== auditedTaskId) continue;
    if (relative.endsWith('.json')) {
      let value;
      try { value = JSON.parse(await fsp.readFile(file, 'utf8')); }
      catch (error) { findings.push(finding('critical','invalid_json',relative,'JSON parse lỗi',error.message)); continue; }
      const lower = path.basename(file).toLowerCase();
      const taskArtifact = relative.includes('/runtime/tasks/');
      // Task directories contain several domain-specific planning artifacts
      // (scene-plan.json, p10-card-rewrite-plan.json, ...). They have their own
      // schemas and must not be mistaken for the legacy chapter-plan schema.
      const type = lower.endsWith('-plan.json') && !taskArtifact ? 'plan' : lower.endsWith('-audit.json') || lower === 'deterministic-audit.json' ? 'audit' : lower.includes('patch') && !relative.includes('/cache/') ? 'patch' : relative.includes('/jobs/') ? 'job' : lower.endsWith('-context.json') && !lower.includes('manifest') ? 'context' : null;
      if (type) for (const error of validateObject(type, value)) findings.push(finding('major','schema',relative,error,'Schema không hợp lệ'));
      if (type === 'plan' && value.chapterId) {
        if (seenChapterPlan.has(value.chapterId)) findings.push(finding('major','duplicate_plan',relative,`Trùng plan cho ${value.chapterId}`,seenChapterPlan.get(value.chapterId)));
        seenChapterPlan.set(value.chapterId, relative);
      }
      if (type === 'patch') {
        try { safeResolve(value.targetFile); } catch (error) { findings.push(finding('critical','unsafe_patch',relative,error.message,'Patch target không an toàn')); }
      }
      for (const key of ['planFile','contextFile','draftFile']) if (value[key] && !fs.existsSync(safeResolve(value[key]))) findings.push(finding('major','broken_reference',relative,`${key} không tồn tại`,value[key]));
    }
    if (relative.includes('/drafts/') && relative.endsWith('.md')) {
      const match = path.basename(relative).match(/^(chapter-\d{4,})-v(\d+)\.md$/);
      if (match) {
        const arr = draftVersions.get(match[1]) ?? []; arr.push(Number(match[2])); draftVersions.set(match[1], arr);
      }
    }
  }
  for (const [chapter, versions] of draftVersions) {
    versions.sort((a,b)=>a-b);
    for (let i=0;i<versions.length;i+=1) if (versions[i] !== i+1) findings.push(finding('major','draft_version_gap',`.novelos/drafts/${chapter}`,`Version không tuần tự: ${versions.join(', ')}`,'Draft phải bắt đầu v1 và tăng từng bước'));
  }
  const canonRuntime = await walkFiles(path.join(ROOT,'canon'), { extensions: new Set(['.json','.patch']) });
  for (const file of canonRuntime) findings.push(finding('major','runtime_in_canon',rel(file),'Phát hiện artifact runtime trong canon','Di chuyển ra .novelos/'));
  const report = { schemaVersion:'1.0', generatedAt:nowIso(), findings };
  await writeJson(path.join(RUNTIME,'audits','deterministic-audit.json'), report);
  await atomicWrite(path.join(RUNTIME,'audits','deterministic-audit.md'), `# Deterministic Audit\n\n- Thời gian: ${report.generatedAt}\n- Tổng finding: ${findings.length}\n\n${findings.map((x)=>`## ${x.severity.toUpperCase()} — ${x.category}\n- File: \`${x.file}\`\n- Claim: ${x.claim}\n- Conflict: ${x.conflict}\n`).join('\n') || 'Không phát hiện lỗi.'}\n`);
  return report;
}
function finding(severity,category,file,claim,conflict) { return { id:`AUD-${crypto.randomUUID().slice(0,8)}`, severity, category, status:'open', file, location:'', claim, conflict, evidence:[], suggestedFix:'', requiresUserDecision:false }; }

export async function createSnapshot({ name, files }) {
  if (!name) fail('Thiếu --name.', 'MISSING_NAME');
  const list = Array.isArray(files) ? files : typeof files === 'string' ? files.split(',').filter(Boolean) : [];
  if (!list.length) fail('Thiếu --files.', 'MISSING_FILES');
  const id = `${new Date().toISOString().replace(/[:.]/g,'-')}-${String(name).replace(/[^a-zA-Z0-9._-]+/g,'-')}`;
  const dir = path.join(RUNTIME,'snapshots',id); await ensureDir(dir);
  const manifest = { schemaVersion:'1.0', id, name, createdAt:nowIso(), files:[] };
  for (const item of list) {
    const source = safeResolve(item,{mustExist:true});
    const stat = await fsp.stat(source); if (!stat.isFile()) fail(`Snapshot chỉ hỗ trợ file: ${item}`,'NOT_A_FILE');
    const relative = rel(source); if (relative.startsWith('.git/') || relative.includes('node_modules/') || relative.startsWith('dist/')) fail(`Không snapshot path bị cấm: ${relative}`,'SNAPSHOT_PATH_FORBIDDEN');
    const target = path.join(dir,'files',relative); await ensureDir(path.dirname(target)); await fsp.copyFile(source,target);
    manifest.files.push({ path:relative, hash:await fileHash(source), size:stat.size });
  }
  await writeJson(path.join(dir,'manifest.json'),manifest); return manifest;
}
export async function restoreSnapshot({ id, dryRun = true, approved = false }) {
  const dir = safeResolve(`.novelos/snapshots/${id}`,{mustExist:true});
  const manifest = await readJson(path.join(dir,'manifest.json'));
  const changes=[];
  for (const item of manifest.files) {
    const snapshotFile=path.join(dir,'files',item.path); const target=safeResolve(item.path);
    const currentHash=fs.existsSync(target)?await fileHash(target):null; const snapshotHash=await fileHash(snapshotFile);
    changes.push({path:item.path,currentHash,snapshotHash,changed:currentHash!==snapshotHash});
  }
  if (!dryRun) {
    if (!approved) fail('Restore yêu cầu --approved.','APPROVAL_REQUIRED');
    const existing=changes.filter((x)=>fs.existsSync(safeResolve(x.path))).map((x)=>x.path);
    if (existing.length) await createSnapshot({name:`before-restore-${id}`,files:existing});
    for (const item of manifest.files) { const source=path.join(dir,'files',item.path); const target=safeResolve(item.path); await ensureDir(path.dirname(target)); await fsp.copyFile(source,target); }
    await appendActivity({action:'snapshot.restore',target:id,result:'success'});
  }
  return {id,dryRun,changes};
}

export async function deriveState() {
  const index = await getIndex();
  const characters = index.entries.filter((e)=>e.category==='character').map((e)=>({id:sha256(e.path).slice(0,12),name:e.title,aliases:e.aliases,location:null,cultivation:null,injuries:[],items:[],relationships:[],knownSecrets:[],unknownSecrets:[],lastAppearance:null,derivedFrom:[e.path],lastIndexedHash:e.hash,stale:false}));
  const timeline=[]; const foreshadowing=[];
  for (const entry of index.entries.filter((e)=>['canon','chapter'].includes(e.category))) {
    const content=await fsp.readFile(safeResolve(entry.path,{mustExist:true}),'utf8');
    const lines=content.split(/\r?\n/);
    lines.forEach((line,i)=>{
      if (/\b(timeline|mốc|năm|tháng|ngày|C\d{2}|chương\s+\d+)\b/iu.test(line) && line.trim().length<260) timeline.push({id:`EVT-${sha256(`${entry.path}:${i}`).slice(0,10)}`,label:stripMarkdown(line).slice(0,220),time:null,order:timeline.length+1,location:null,participants:[],source:{path:entry.path,line:i+1},confidence:'derived',conflicts:[]});
      if (/(phục bút|伏笔|cài|trả|payoff|foreshadow)/iu.test(line)) foreshadowing.push({id:`FS-${sha256(`${entry.path}:${i}`).slice(0,10)}`,setup:stripMarkdown(line).slice(0,240),source:{path:entry.path,line:i+1},status:/đã trả|payoff/iu.test(line)?'paid_off':'open',expectedPayoff:null,actualPayoff:null,relatedCharacters:[],relatedArc:null,overdue:false});
    });
  }
  const generatedAt=nowIso();
  await writeJson(path.join(RUNTIME,'state','project-state.json'),{schemaVersion:'1.0',generatedAt,sourceIndexGeneratedAt:index.generatedAt,counts:{characters:characters.length,timeline:timeline.length,foreshadowing:foreshadowing.length},authority:'derived-only'});
  await writeJson(path.join(RUNTIME,'state','characters','characters.json'),{schemaVersion:'1.0',generatedAt,characters});
  await writeJson(path.join(RUNTIME,'state','timeline','timeline.json'),{schemaVersion:'1.0',generatedAt,events:timeline.slice(0,5000)});
  await writeJson(path.join(RUNTIME,'state','foreshadowing','foreshadowing.json'),{schemaVersion:'1.0',generatedAt,records:foreshadowing.slice(0,5000)});
  const conflicts=[];
  const duplicateNames=new Map(); for(const c of characters){const key=c.name.toLowerCase(); const arr=duplicateNames.get(key)??[];arr.push(c);duplicateNames.set(key,arr);} for(const [name,list] of duplicateNames) if(list.length>1) conflicts.push({severity:'note',category:'duplicate_character_name',name,sources:list.flatMap((x)=>x.derivedFrom)});
  await writeJson(path.join(RUNTIME,'reports','derived-conflicts.json'),{schemaVersion:'1.0',generatedAt,conflicts});
  return {characters:characters.length,timeline:timeline.length,foreshadowing:foreshadowing.length,conflicts:conflicts.length};
}

export async function createJob(args) {
  const type=args.type??'status'; const chapterId=args.chapter??args.chapterId??null;
  if(chapterId&&!CHAPTER_RE.test(chapterId)) fail('Chapter ID không hợp lệ.','INVALID_CHAPTER_ID');
  const id=args.id??`job-${new Date().toISOString().replace(/[-:TZ.]/g,'').slice(0,14)}-${crypto.randomBytes(2).toString('hex')}`;
  const skill=args.skill??'codex-story-os';
  const prompt=args.prompt??`Đọc AGENTS.md và .agents/skills/codex-story-os/SKILL.md. Đây là legacy Studio job ${id} (${type}). Dựng task-scoped context bằng Codex Story OS trước khi xử lý; không đọc tràn toàn repo và không sửa canon ngoài phạm vi người dùng yêu cầu.`;
  const job={schemaVersion:'1.0',id,type,status:'pending',skill,title:args.title??`${type}${chapterId?` ${chapterId}`:''}`,priority:args.priority??'normal',chapterId,inputFiles:asArray(args.input),outputFiles:asArray(args.output),requiresApproval:Boolean(args.requiresApproval),allowedWrites:asArray(args.allowedWrite),prompt,createdAt:nowIso(),startedAt:null,completedAt:null,error:null};
  const file=path.join(RUNTIME,'jobs','pending',`${id}.json`); await writeJson(file,job); await appendActivity({action:'job.create',target:id,result:'success'}); return job;
}
function asArray(value){return value===undefined?[]:Array.isArray(value)?value:String(value).split(',').map((x)=>x.trim()).filter(Boolean);}
export async function listJobs() { const out=[]; for(const status of ['pending','running','completed','failed']) for(const file of await walkFiles(path.join(RUNTIME,'jobs',status),{extensions:new Set(['.json'])})) { const job=await readJson(file); out.push({...job,_file:rel(file)}); } return out.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)); }
export async function moveJob(id,status,{error=null,result=null}={}) { if(!['pending','running','completed','failed'].includes(status)) fail('Trạng thái job không hợp lệ.','INVALID_JOB_STATUS'); const jobs=await listJobs(); const job=jobs.find((x)=>x.id===id); if(!job) fail(`Không tìm thấy job ${id}`,'JOB_NOT_FOUND'); const source=safeResolve(job._file,{mustExist:true}); const updated={...job}; delete updated._file; updated.status=status; if(status==='running') updated.startedAt=nowIso(); if(['completed','failed'].includes(status)) updated.completedAt=nowIso(); updated.error=error; if(result!==null) updated.result=result; const target=path.join(RUNTIME,'jobs',status,`${id}.json`); await writeJson(target,updated); if(source!==target) await fsp.unlink(source); await appendActivity({action:'job.move',target:id,result:status}); return updated; }
export async function exportJobPrompt(id) { const job=(await listJobs()).find((x)=>x.id===id); if(!job) fail(`Không tìm thấy job ${id}`,'JOB_NOT_FOUND'); return `# Novel OS Job ${job.id}\n\n- Type: ${job.type}\n- Skill: ${job.skill}\n- Chapter: ${job.chapterId??'N/A'}\n- Input: ${job.inputFiles.join(', ')||'N/A'}\n- Output: ${job.outputFiles.join(', ')||'N/A'}\n\n${job.prompt}\n\nKhi hoàn tất, cập nhật đúng job lifecycle và ghi result. Không làm ngoài scope.`; }
export async function recoverJobs() { const jobs=await listJobs(); const recovered=[]; for(const job of jobs.filter((x)=>x.status==='running')) { const age=Date.now()-new Date(job.startedAt??job.createdAt).getTime(); if(age>60*60*1000){await moveJob(job.id,'failed',{error:{code:'STALE_RUNNING_JOB',message:'Job running quá 1 giờ; đã recovery.'}});recovered.push(job.id);} } return recovered; }

export async function patchDryRun(fileArg) {
  const file=safeResolve(fileArg,{mustExist:true}); const patch=await readJson(file); const errors=validateObject('patch',patch); if(errors.length) return {ok:false,errors};
  const target=safeResolve(patch.targetFile); const exists=fs.existsSync(target); const currentHash=exists?await fileHash(target):null; const stale=patch.targetHash!==currentHash;
  return {ok:!stale,stale,target:patch.targetFile,currentHash,expectedHash:patch.targetHash,hasProposedContent:typeof patch.proposedContent==='string',status:patch.status};
}
export async function applyPatch(fileArg,{approved=false,dryRun=false}={}) {
  const check=await patchDryRun(fileArg); if(dryRun) return check; if(!approved) fail('Áp dụng patch yêu cầu --approved.','APPROVAL_REQUIRED'); if(!check.ok) fail('Patch stale hoặc không hợp lệ.','STALE_PATCH',check); const file=safeResolve(fileArg,{mustExist:true}); const patch=await readJson(file); if(!['approved','pending'].includes(patch.status)) fail(`Không thể apply patch status=${patch.status}`,'PATCH_STATUS'); if(typeof patch.proposedContent!=='string') fail('Patch thiếu proposedContent.','PATCH_CONTENT_MISSING'); const target=safeResolve(patch.targetFile); if(fs.existsSync(target)) await createSnapshot({name:`before-patch-${patch.id}`,files:[patch.targetFile]}); await atomicWrite(target,patch.proposedContent.endsWith('\n')?patch.proposedContent:`${patch.proposedContent}\n`); patch.status='applied'; patch.approvedAt=patch.approvedAt??nowIso(); patch.appliedAt=nowIso(); await writeJson(file,patch); await appendActivity({action:'patch.apply',target:patch.targetFile,result:'success',patch:patch.id}); return {ok:true,target:patch.targetFile,hash:await fileHash(target)};
}

export async function statusReport() {
  const index=await getIndex(); const jobs=await listJobs(); const counts={};
  for(const [key,dir,exts] of [['contexts','contexts',['.json','.md']],['plans','plans',['.json','.md']],['drafts','drafts',['.md']],['audits','audits',['.json','.md']],['patches','patches',['.json','.patch']],['snapshots','snapshots',null]]) counts[key]=(await walkFiles(path.join(RUNTIME,dir),{extensions:exts?new Set(exts):null})).filter((f)=>path.basename(f)!=='.gitkeep').length;
  counts.jobs={pending:jobs.filter((x)=>x.status==='pending').length,running:jobs.filter((x)=>x.status==='running').length,completed:jobs.filter((x)=>x.status==='completed').length,failed:jobs.filter((x)=>x.status==='failed').length};
  const staleContexts=[]; for(const file of await walkFiles(path.join(RUNTIME,'contexts'),{extensions:new Set(['.json'])})) { const data=await readJson(file); const stale=await checkStale(data); if(stale.stale) staleContexts.push({file:rel(file),changes:stale.changes}); }
  const auditFile=path.join(RUNTIME,'audits','deterministic-audit.json'); const audit=fs.existsSync(auditFile)?await readJson(auditFile):{findings:[]};
  const report={schemaVersion:'1.0',generatedAt:nowIso(),sourceFiles:index.count,counts,staleContexts,openFindings:audit.findings.filter((x)=>x.status==='open').length,pendingPatches:(await walkFiles(path.join(RUNTIME,'patches'),{extensions:new Set(['.json'])})).length};
  await writeJson(path.join(RUNTIME,'reports','status-report.json'),report); await atomicWrite(path.join(RUNTIME,'reports','status-report.md'),`# Novel OS Status\n\n- Generated: ${report.generatedAt}\n- Source files indexed: ${report.sourceFiles}\n- Contexts: ${counts.contexts}\n- Plans: ${counts.plans}\n- Drafts: ${counts.drafts}\n- Audits: ${counts.audits}\n- Patches: ${counts.patches}\n- Snapshots: ${counts.snapshots}\n- Jobs pending/running/completed/failed: ${counts.jobs.pending}/${counts.jobs.running}/${counts.jobs.completed}/${counts.jobs.failed}\n- Stale contexts: ${staleContexts.length}\n- Open deterministic findings: ${report.openFindings}\n`); return report;
}

export async function appendActivity(entry) { const file=path.join(RUNTIME,'reports','activity-log.jsonl'); await ensureDir(path.dirname(file)); await fsp.appendFile(file,`${JSON.stringify({time:nowIso(),actor:'novel-os',...entry})}\n`,'utf8'); }

export function gitCommand(args) { const result=spawnSync('git',args,{cwd:ROOT,encoding:'utf8'}); return {ok:result.status===0,status:result.status,stdout:result.stdout??'',stderr:result.stderr??''}; }
export function codexStatus() { const result=spawnSync('codex',['--version'],{cwd:ROOT,encoding:'utf8'}); return {available:result.status===0,version:(result.stdout||result.stderr||'').trim()}; }
export function runCodex(prompt,{timeoutMs=900000}={}) { const result=spawnSync('codex',['exec',prompt],{cwd:ROOT,encoding:'utf8',timeout:timeoutMs,maxBuffer:20*1024*1024}); return {ok:result.status===0,status:result.status,stdout:result.stdout??'',stderr:result.stderr??'',signal:result.signal}; }
