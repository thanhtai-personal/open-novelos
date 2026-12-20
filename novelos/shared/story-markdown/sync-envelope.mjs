import { upsertNovelOsSyncId } from './markdown-utils.mjs';

const FIELD_NAMES = {
  title: 'novelosSyncTitle',
  status: 'novelosSyncStatus',
  subtype: 'novelosSyncSubtype',
  naturalHash: 'novelosSyncNaturalHash',
};
const FIELD_PATTERN = /^novelosSync(?:Title|Status|Subtype|NaturalHash):\s*/u;

export function readNovelOsSyncEnvelope(content) {
  const source = normalize(content);
  const block = frontmatterBlock(source);
  if (!block) return null;
  const values = {};
  for (const line of block.body.split(/\r?\n/u)) {
    if (/^\s/u.test(line)) continue;
    for (const [key, field] of Object.entries(FIELD_NAMES)) {
      const match = new RegExp(`^${field}:\\s*(.*)$`, 'u').exec(line);
      if (match) values[key] = decodeScalar(match[1]);
    }
  }
  if (!values.naturalHash) return null;
  return {
    title: String(values.title ?? ''),
    status: String(values.status ?? ''),
    subtype: String(values.subtype ?? ''),
    naturalHash: String(values.naturalHash),
  };
}

export function upsertNovelOsSyncEnvelope(content, envelope) {
  const source = upsertNovelOsSyncId(content, envelope.syncId);
  const block = frontmatterBlock(source);
  if (!block) return source;
  const lines = block.body
    .split(/\r?\n/u)
    .filter((line) => !FIELD_PATTERN.test(line.trim()));
  lines.push(
    `${FIELD_NAMES.title}: ${encodeScalar(envelope.title)}`,
    `${FIELD_NAMES.status}: ${encodeScalar(envelope.status)}`,
    `${FIELD_NAMES.subtype}: ${encodeScalar(envelope.subtype)}`,
    `${FIELD_NAMES.naturalHash}: ${encodeScalar(envelope.naturalHash)}`,
  );
  return `---\n${lines.join('\n')}\n---${source.slice(block.end)}`;
}

export function stripNovelOsSyncEnvelope(content) {
  const source = normalize(content);
  const block = frontmatterBlock(source);
  if (!block) return source;
  const lines = block.body
    .split(/\r?\n/u)
    .filter((line) => !FIELD_PATTERN.test(line.trim()));
  return `---\n${lines.join('\n')}\n---${source.slice(block.end)}`;
}

function encodeScalar(value) {
  return JSON.stringify(String(value ?? ''));
}

function decodeScalar(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  try {
    const parsed = JSON.parse(text);
    return typeof parsed === 'string' ? parsed : text;
  } catch {
    return text.replace(/^['"]|['"]$/gu, '');
  }
}

function normalize(content) {
  return String(content).replace(/\r\n?/gu, '\n');
}

function frontmatterBlock(content) {
  const source = String(content);
  if (!source.startsWith('---\n')) return null;
  const endMarker = source.indexOf('\n---', 4);
  if (endMarker < 0) return null;
  const endLine = source.indexOf('\n', endMarker + 4);
  return {
    body: source.slice(4, endMarker),
    end: endLine >= 0 ? endLine : source.length,
  };
}
