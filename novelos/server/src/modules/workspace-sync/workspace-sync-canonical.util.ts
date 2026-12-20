export type CanonicalWorkspaceSyncRecordInput = {
  recordType: string;
  subtype: string;
  title: string;
  status: string;
  sourceRef: string;
  contentMd: string;
  contentJson?: Record<string, unknown> | null;
};

export function canonicalWorkspaceSyncRecordString(
  record: CanonicalWorkspaceSyncRecordInput,
): string {
  const recordType = String(record.recordType || '');
  const subtype = String(record.subtype || '');
  return stableStringify({
    recordType,
    subtype,
    title: String(record.title || '').trim(),
    status: String(record.status || ''),
    sourceRef: normalizeSourceRef(record.sourceRef),
    contentMd:
      recordType === 'PROJECT_DATA'
        ? ''
        : normalizeMarkdown(stripNovelOsSyncId(record.contentMd || '')),
    contentJson:
      syncsStructuredContent(recordType, subtype) &&
      record.contentJson &&
      typeof record.contentJson === 'object'
        ? record.contentJson
        : null,
  });
}

function syncsStructuredContent(recordType: string, subtype: string): boolean {
  return (
    ['SKILL', 'PROJECT_DATA'].includes(recordType) ||
    (recordType === 'DOCUMENT' &&
      ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(subtype))
  );
}

function normalizeSourceRef(value: string): string {
  return String(value || '')
    .replaceAll('\\', '/')
    .replace(/^\/+/u, '')
    .replace(/\/{2,}/gu, '/');
}

function normalizeMarkdown(content: string): string {
  return String(content).replace(/\r\n?/gu, '\n').replace(/\s+$/u, '');
}

function stripNovelOsSyncId(content: string): string {
  const source = normalizeMarkdown(content);
  const block = frontmatterBlock(source);
  if (!block) return source;

  const lines = block.body.split(/\r?\n/u);
  const output: string[] = [];
  let inNovelOs = false;
  let novelOsHasOtherFields = false;
  let novelOsHeaderIndex = -1;

  for (const line of lines) {
    if (
      /^novelosSync(?:Id|Title|Status|Subtype|NaturalHash):\s*/u.test(
        line.trim(),
      )
    ) {
      continue;
    }
    if (/^novelos:\s*$/u.test(line.trim()) && !/^\s/u.test(line)) {
      inNovelOs = true;
      novelOsHasOtherFields = false;
      novelOsHeaderIndex = output.length;
      output.push(line);
      continue;
    }
    if (inNovelOs) {
      if (/^\s{2,}syncId:\s*/u.test(line)) continue;
      if (/^\s{2,}\S/u.test(line)) {
        novelOsHasOtherFields = true;
        output.push(line);
        continue;
      }
      if (/^\S/u.test(line) && line.trim()) {
        if (!novelOsHasOtherFields && novelOsHeaderIndex >= 0) {
          output.splice(novelOsHeaderIndex, 1);
        }
        inNovelOs = false;
        novelOsHeaderIndex = -1;
      }
    }
    output.push(line);
  }

  if (inNovelOs && !novelOsHasOtherFields && novelOsHeaderIndex >= 0) {
    output.splice(novelOsHeaderIndex, 1);
  }

  const body = output
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
  const rest = source.slice(block.end);
  if (!body) return rest.replace(/^\s+/u, '');
  return `---\n${body}\n---${rest}`;
}

function frontmatterBlock(
  content: string,
): { body: string; end: number } | null {
  const source = String(content);
  if (!source.startsWith('---\n') && !source.startsWith('---\r\n')) {
    return null;
  }
  const normalized = source.replace(/\r\n?/gu, '\n');
  const endMarker = normalized.indexOf('\n---', 4);
  if (endMarker < 0) return null;
  const endLine = normalized.indexOf('\n', endMarker + 4);
  const end = endLine >= 0 ? endLine : normalized.length;
  return {
    body: normalized.slice(4, endMarker),
    end,
  };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((child) => stableStringify(child)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    return `{${entries
      .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}
