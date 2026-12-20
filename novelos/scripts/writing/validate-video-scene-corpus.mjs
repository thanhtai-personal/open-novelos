import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const novelosRoot = path.resolve(here, '..', '..');
const corpusRoot = path.join(
  novelosRoot,
  'projects',
  'demo-story',
  'writing-profile',
  'examples',
  'gold',
  'video-derived'
);
const indexFile = path.join(corpusRoot, 'INDEX.md');

const REQUIRED = ['id', 'source', 'scene_class', 'scene_type', 'search_terms', 'facets', 'use_when'];
const CLASS_BY_PREFIX = new Map([
  ['V-CEL-', 'scenery'],
  ['V-COM-', 'combat'],
  ['V-WAR-', 'war'],
  ['V-FOR-', 'formation'],
  ['V-BRK-', 'breakthrough'],
  ['V-PWR-', 'power_manifestation'],
  ['V-REL-', 'relationship'],
  ['V-CHR-', 'character']
]);

function frontMatter(text, file) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`${file}: thiếu YAML front matter.`);
  return match[1];
}

function scalar(fm, key) {
  const match = fm.match(new RegExp(`^${key}:\\s*["']?([^"'\\n]+)["']?\\s*$`, 'm'));
  return match?.[1]?.trim() ?? '';
}

function listField(fm, key) {
  const match = fm.match(new RegExp(`^${key}:\\s*\\[(.*?)\\]\\s*$`, 'm'));
  if (!match) return [];
  return match[1]
    .split(/,\s*(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/)
    .map((value) => value.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
}

function expectedClass(id) {
  for (const [prefix, sceneClass] of CLASS_BY_PREFIX) {
    if (id.startsWith(prefix)) return sceneClass;
  }
  return null;
}

const names = (await fs.readdir(corpusRoot))
  .filter((name) => /^V-[A-Z]+-\d+_.+\.md$/u.test(name))
  .sort((a, b) => a.localeCompare(b, 'vi'));
const indexText = await fs.readFile(indexFile, 'utf8');
const seenIds = new Map();
const failures = [];
const classCounts = new Map();

for (const name of names) {
  const abs = path.join(corpusRoot, name);
  const text = await fs.readFile(abs, 'utf8');
  let fm;
  try {
    fm = frontMatter(text, name);
  } catch (error) {
    failures.push(error.message);
    continue;
  }

  for (const key of REQUIRED) {
    const value = ['search_terms', 'facets', 'use_when'].includes(key) ? listField(fm, key) : scalar(fm, key);
    if (Array.isArray(value) ? value.length === 0 : !value) failures.push(`${name}: thiếu hoặc rỗng \`${key}\`.`);
  }

  const id = scalar(fm, 'id');
  const sceneClass = scalar(fm, 'scene_class');
  const sceneType = scalar(fm, 'scene_type');
  const searchTerms = listField(fm, 'search_terms');
  const facets = listField(fm, 'facets');
  const useWhen = listField(fm, 'use_when');

  if (id && !name.startsWith(`${id}_`)) failures.push(`${name}: filename phải bắt đầu bằng \`${id}_\`.`);
  if (seenIds.has(id)) failures.push(`${name}: ID \`${id}\` trùng với ${seenIds.get(id)}.`);
  else seenIds.set(id, name);

  const expected = expectedClass(id);
  if (!expected) failures.push(`${name}: prefix ID chưa có taxonomy scene_class.`);
  else if (sceneClass !== expected) failures.push(`${name}: scene_class=${sceneClass} nhưng prefix ${id} yêu cầu ${expected}.`);

  if (!/^[a-z0-9_]+$/u.test(sceneType)) failures.push(`${name}: scene_type phải là snake_case ASCII.`);
  if (searchTerms.length < 2) failures.push(`${name}: search_terms nên có ít nhất 2 cụm tra cứu.`);
  if (new Set(searchTerms).size !== searchTerms.length) failures.push(`${name}: search_terms có phần tử trùng.`);
  if (new Set(facets).size !== facets.length) failures.push(`${name}: facets có phần tử trùng.`);
  if (new Set(useWhen).size !== useWhen.length) failures.push(`${name}: use_when có phần tử trùng.`);
  if (!indexText.includes(`\`${id}\``)) failures.push(`${name}: chưa được liệt kê trong INDEX.md.`);

  classCounts.set(sceneClass, (classCounts.get(sceneClass) ?? 0) + 1);
}

const indexedIds = [...indexText.matchAll(/\|\s*`(V-[A-Z]+-\d+)`\s*\|/gu)].map((match) => match[1]);
for (const id of indexedIds) {
  if (!seenIds.has(id)) failures.push(`INDEX.md: ${id} không có scene file tương ứng.`);
}

if (indexedIds.length !== new Set(indexedIds).size) failures.push('INDEX.md: có ID bị lặp.');
if (indexedIds.length !== names.length) failures.push(`INDEX.md: có ${indexedIds.length} scene nhưng corpus có ${names.length} file.`);

if (failures.length) {
  console.error(`Scene corpus FAIL (${failures.length} lỗi):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  const summary = [...classCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([sceneClass, count]) => `${sceneClass}=${count}`)
    .join(', ');
  console.log(`Scene corpus OK: ${names.length} scene; ${summary}`);
}
