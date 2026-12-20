import { BadRequestException } from '@nestjs/common';
import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';

const MARKER_PREFIX = 'NOVELOS_SYNC_V1:';
const RICH_TEXT_LIMIT = 1800;
const METADATA_LIMIT = 160_000;

type JsonObject = Record<string, unknown>;

export type NotionSyncMarker = Pick<
  WorkspaceStorageRecord,
  | 'syncId'
  | 'recordType'
  | 'subtype'
  | 'title'
  | 'sourceRef'
  | 'status'
  | 'contentJson'
> & { projectSyncId: string };

export function buildNotionPageChildren(
  record: WorkspaceStorageRecord,
  projectSyncId: string,
): JsonObject[] {
  const marker = encodeMarker(record, projectSyncId);
  const metadataChunks = splitText(marker, RICH_TEXT_LIMIT);
  if (metadataChunks.length > 80) {
    throw new BadRequestException('NOTION_SYNC_RECORD_METADATA_TOO_LARGE');
  }
  const metadataToggle: JsonObject = {
    object: 'block',
    type: 'toggle',
    toggle: {
      rich_text: richText('NovelOS sync metadata · do not edit'),
      children: metadataChunks.map((chunk, index) => ({
        object: 'block',
        type: 'code',
        code: {
          language: 'plain text',
          rich_text: richText(
            `${MARKER_PREFIX}${index + 1}/${metadataChunks.length}:${chunk}`,
          ),
        },
      })),
    },
  };
  return [metadataToggle, ...markdownToBlocks(record.contentMd)];
}

export function parseNotionSyncMarker(
  blocks: JsonObject[],
): NotionSyncMarker | null {
  const metadata = blocks.find((block) => block.type === 'toggle');
  if (!metadata) return null;
  const nested = objectField(metadata, 'toggle');
  const children = arrayField(nested, 'children');
  const chunks = children
    .flatMap((block) =>
      richTextContent(objectField(block, 'code'), 'rich_text'),
    )
    .filter((text) => text.startsWith(MARKER_PREFIX))
    .map((text) => text.slice(MARKER_PREFIX.length));
  if (!chunks.length) return null;
  const parsed = chunks.map((chunk) => {
    const match = /^(\d+)\/(\d+):(.*)$/su.exec(chunk);
    return match
      ? { index: Number(match[1]), count: Number(match[2]), value: match[3] }
      : null;
  });
  if (parsed.some((chunk) => !chunk)) return null;
  const first = parsed[0]!;
  if (
    parsed.length !== first.count ||
    parsed.some((chunk) => chunk!.count !== first.count)
  )
    return null;
  const serialized = parsed
    .sort((left, right) => left!.index - right!.index)
    .map((chunk) => chunk!.value)
    .join('');
  try {
    const decoded = JSON.parse(
      Buffer.from(serialized, 'base64url').toString('utf8'),
    ) as unknown;
    return isNotionSyncMarker(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export function isNovelOsMetadataToggle(blocks: JsonObject[]): boolean {
  return blocks.some((block) => {
    if (block.type !== 'toggle') return false;
    const toggle = objectField(block, 'toggle');
    const hasTitle = richTextContent(toggle, 'rich_text').some((text) =>
      text.startsWith('NovelOS sync metadata'),
    );
    const hasMarkerChunk = arrayField(toggle, 'children').some((child) =>
      richTextContent(objectField(child, 'code'), 'rich_text').some((text) =>
        text.startsWith(MARKER_PREFIX),
      ),
    );
    return hasTitle || hasMarkerChunk;
  });
}

export function hasOnlySupportedNotionBlocks(blocks: JsonObject[]): boolean {
  const supported = new Set([
    'paragraph',
    'heading_1',
    'heading_2',
    'heading_3',
    'bulleted_list_item',
    'numbered_list_item',
    'to_do',
    'code',
    'quote',
    'divider',
  ]);
  return blocks.every((block) => {
    if (block.type === 'toggle') return true;
    return (
      typeof block.type === 'string' &&
      supported.has(block.type) &&
      block.has_children !== true
    );
  });
}

export function notionBlocksToMarkdown(blocks: JsonObject[]): string {
  const markdown = blocks
    .filter((block) => block.type !== 'toggle')
    .map((block) => blockToMarkdown(block))
    .filter((line) => line !== null)
    .join('\n');
  if (markdown.length > 2_000_000) {
    throw new BadRequestException('NOTION_SYNC_RECORD_CONTENT_TOO_LARGE');
  }
  return markdown;
}

export function markdownToBlocks(markdown: string): JsonObject[] {
  const lines = markdown.replace(/\r\n?/gu, '\n').split('\n');
  const blocks: JsonObject[] = [];
  let codeLines: string[] | null = null;
  for (const line of lines) {
    if (line.startsWith('```')) {
      if (codeLines) {
        blocks.push(codeBlock(codeLines.join('\n')));
        codeLines = null;
      } else {
        codeLines = [];
      }
      continue;
    }
    if (codeLines) {
      codeLines.push(line);
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/u.exec(line);
    if (heading) {
      const type = `heading_${heading[1].length}`;
      blocks.push({
        object: 'block',
        type,
        [type]: { rich_text: richText(heading[2]) },
      });
      continue;
    }
    const todo = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/u.exec(line);
    if (todo) {
      blocks.push({
        object: 'block',
        type: 'to_do',
        to_do: {
          checked: todo[1].toLowerCase() === 'x',
          rich_text: richText(todo[2]),
        },
      });
      continue;
    }
    const bullet = /^\s*[-*+]\s+(.*)$/u.exec(line);
    if (bullet) {
      blocks.push({
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: { rich_text: richText(bullet[1]) },
      });
      continue;
    }
    const numbered = /^\s*\d+[.)]\s+(.*)$/u.exec(line);
    if (numbered) {
      blocks.push({
        object: 'block',
        type: 'numbered_list_item',
        numbered_list_item: { rich_text: richText(numbered[1]) },
      });
      continue;
    }
    blocks.push({
      object: 'block',
      type: 'paragraph',
      paragraph: { rich_text: richText(line || ' ') },
    });
  }
  if (codeLines) blocks.push(codeBlock(codeLines.join('\n')));
  return blocks;
}

function blockToMarkdown(block: JsonObject): string | null {
  const type = typeof block.type === 'string' ? block.type : '';
  const value = objectField(block, type);
  const text = richTextContent(value, 'rich_text').join('');
  if (type === 'paragraph') return text === ' ' ? '' : text;
  if (type === 'heading_1') return `# ${text}`;
  if (type === 'heading_2') return `## ${text}`;
  if (type === 'heading_3') return `### ${text}`;
  if (type === 'bulleted_list_item') return `- ${text}`;
  if (type === 'numbered_list_item') return `1. ${text}`;
  if (type === 'to_do')
    return `- [${value.checked === true ? 'x' : ' '}] ${text}`;
  if (type === 'code') return `\`\`\`\n${text}\n\`\`\``;
  if (type === 'quote') return `> ${text}`;
  if (type === 'divider') return '---';
  return null;
}

function encodeMarker(
  record: WorkspaceStorageRecord,
  projectSyncId: string,
): string {
  const marker: NotionSyncMarker = {
    projectSyncId,
    syncId: record.syncId,
    recordType: record.recordType,
    subtype: record.subtype,
    title: record.title,
    sourceRef: record.sourceRef,
    status: record.status,
    contentJson: record.contentJson,
  };
  const serialized = Buffer.from(JSON.stringify(marker), 'utf8').toString(
    'base64url',
  );
  if (serialized.length > METADATA_LIMIT) {
    throw new BadRequestException('NOTION_SYNC_RECORD_METADATA_TOO_LARGE');
  }
  return serialized;
}

function richText(text: string): JsonObject[] {
  return splitText(text, RICH_TEXT_LIMIT).map((content) => ({
    type: 'text',
    text: { content },
  }));
}

function splitText(text: string, size: number): string[] {
  if (!text) return [''];
  const chunks: string[] = [];
  for (let offset = 0; offset < text.length; offset += size) {
    chunks.push(text.slice(offset, offset + size));
  }
  return chunks;
}

function codeBlock(text: string): JsonObject {
  return {
    object: 'block',
    type: 'code',
    code: { language: 'plain text', rich_text: richText(text) },
  };
}

function richTextContent(value: JsonObject, key: string): string[] {
  const field = value[key];
  if (!Array.isArray(field)) return [];
  return field.map((item) => {
    if (!isObject(item)) return '';
    if (typeof item.plain_text === 'string') return item.plain_text;
    const text = objectField(item, 'text');
    return typeof text.content === 'string' ? text.content : '';
  });
}

function isNotionSyncMarker(value: unknown): value is NotionSyncMarker {
  if (!isObject(value)) return false;
  return (
    typeof value.syncId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      value.syncId,
    ) &&
    typeof value.projectSyncId === 'string' &&
    typeof value.recordType === 'string' &&
    ['DOCUMENT', 'ENTITY', 'IDEA', 'MOTIF', 'SKILL', 'PROJECT_DATA'].includes(
      value.recordType,
    ) &&
    typeof value.subtype === 'string' &&
    value.subtype.length <= 120 &&
    typeof value.title === 'string' &&
    value.title.length <= 500 &&
    typeof value.sourceRef === 'string' &&
    value.sourceRef.length <= 2000 &&
    !value.sourceRef.startsWith('/') &&
    !value.sourceRef.includes('..') &&
    !value.sourceRef.includes('\\') &&
    typeof value.status === 'string' &&
    value.status.length <= 80 &&
    (value.contentJson === null ||
      value.contentJson === undefined ||
      isObject(value.contentJson))
  );
}

function arrayField(value: JsonObject, key: string): JsonObject[] {
  const field = value[key];
  return Array.isArray(field) ? field.filter(isObject) : [];
}

function objectField(value: JsonObject, key: string): JsonObject {
  const field = value[key];
  return isObject(field) ? field : {};
}

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
