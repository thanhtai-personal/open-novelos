import { stripNovelOsSyncId } from '@novelos/root/shared/story-markdown/markdown-utils.mjs';
import { stripNovelOsSyncEnvelope } from '@novelos/root/shared/story-markdown/sync-envelope.mjs';

export function serializeSyncRecord(record) {
  const content = cleanNovelOsMetadata(String(record?.contentMd || '')).trim();
  if (content) return content;

  const title = String(record?.title || record?.syncId || 'Untitled').trim();
  const lines = [`# ${title}`, ''];
  const contentJson =
    record?.contentJson && typeof record.contentJson === 'object'
      ? record.contentJson
      : null;
  const fields =
    contentJson?.fields && typeof contentJson.fields === 'object'
      ? contentJson.fields
      : null;

  if (fields) {
    for (const [label, value] of Object.entries(fields)) {
      if (value === null || value === undefined || value === '') continue;
      lines.push(`**${label}:** ${formatValue(value)}`);
    }
  }

  return lines.join('\n').trimEnd();
}

export function serializeWorkspaceManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function cleanNovelOsMetadata(content) {
  return stripNovelOsSyncId(stripNovelOsSyncEnvelope(content));
}

function formatValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
