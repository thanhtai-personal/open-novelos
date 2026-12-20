import {
  normalizeMarkdown,
  stripNovelOsSyncId,
} from '@novelos/root/shared/story-markdown/markdown-utils.mjs';
import { stripNovelOsSyncEnvelope } from '@novelos/root/shared/story-markdown/sync-envelope.mjs';

export function canonicalSyncRecordValue(record) {
  const recordType = String(record.recordType || '');
  const subtype = String(record.subtype || '');
  return {
    recordType,
    subtype,
    title: String(record.title || '').trim(),
    status: String(record.status || ''),
    sourceRef: normalizeSourceRef(record.sourceRef),
    contentMd: recordType === 'PROJECT_DATA'
      ? ''
      : normalizeMarkdown(stripNovelOsSyncId(stripNovelOsSyncEnvelope(record.contentMd || ''))),
    contentJson: syncsStructuredContent(recordType, subtype)
      && record.contentJson && typeof record.contentJson === 'object'
      ? record.contentJson
      : null,
  };
}

export function canonicalSyncRecordString(record) {
  return stableStringify(canonicalSyncRecordValue(record));
}

export async function hashSyncRecord(record) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is not available');
  }
  const bytes = new TextEncoder().encode(canonicalSyncRecordString(record));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeSourceRef(value) {
  return String(value || '')
    .replaceAll('\\', '/')
    .replace(/^\/+/u, '')
    .replace(/\/{2,}/gu, '/');
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((child) => stableStringify(child)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    return `{${entries
      .map(
        ([key, child]) =>
          `${JSON.stringify(key)}:${stableStringify(child)}`,
      )
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function syncsStructuredContent(recordType, subtype) {
  return ['SKILL', 'PROJECT_DATA'].includes(recordType)
    || (recordType === 'DOCUMENT' && ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(subtype));
}
