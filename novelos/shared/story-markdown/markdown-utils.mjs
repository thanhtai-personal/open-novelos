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

export function headingTitle(content, fallback = '') {
  const match = String(content).match(/^#\s+(.+)$/mu);
  return match?.[1]?.trim() || fallback;
}

export function boldField(content, label) {
  const pattern = new RegExp(
    `\\*\\*${escapeRegExp(label)}:\\*\\*\\s*(?:\`([^\`]+)\`|([^\\n]+))`,
    'iu',
  );
  const match = String(content).match(pattern);
  return (match?.[1] || match?.[2] || '').trim();
}

export function commaList(value) {
  return String(value || '')
    .split(/[,;]/u)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function frontmatter(content) {
  const block = frontmatterBlock(content);
  if (!block) return {};
  const result = {};
  for (const line of block.body.split(/\r?\n/u)) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/u.exec(line);
    if (match) result[match[1]] = unquote(match[2].trim());
  }
  return result;
}

export function stripFrontmatter(content) {
  const block = frontmatterBlock(content);
  if (!block) return String(content);
  return String(content).slice(block.end).replace(/^\s+/u, '');
}

export function basename(sourceRef) {
  const normalized = String(sourceRef).replaceAll('\\', '/').replace(/\/+$/u, '');
  const slash = normalized.lastIndexOf('/');
  return slash >= 0 ? normalized.slice(slash + 1) : normalized;
}

export function extname(sourceRef) {
  const name = basename(sourceRef);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot) : '';
}

export function basenameWithoutExtension(sourceRef) {
  const name = basename(sourceRef);
  const extension = extname(name);
  return extension ? name.slice(0, -extension.length) : name;
}

export function normalizeMarkdown(content) {
  return String(content).replace(/\r\n?/gu, '\n').replace(/\s+$/u, '');
}

export function readNovelOsSyncId(content) {
  const block = frontmatterBlock(content);
  if (!block) return null;
  const lines = block.body.split(/\r?\n/u);
  let inNovelOs = false;
  for (const line of lines) {
    if (/^novelos:\s*$/u.test(line.trim())) {
      inNovelOs = true;
      continue;
    }
    if (inNovelOs) {
      const nested = /^\s{2,}syncId:\s*(.+)$/u.exec(line);
      if (nested) return cleanSyncId(nested[1]);
      if (/^\S/u.test(line) && line.trim()) inNovelOs = false;
    }
    const flat = /^novelosSyncId:\s*(.+)$/u.exec(line.trim());
    if (flat) return cleanSyncId(flat[1]);
  }
  return null;
}

export function upsertNovelOsSyncId(content, syncId) {
  const value = String(syncId).trim();
  if (!value) throw new Error('syncId is required');
  const source = normalizeMarkdown(content);
  const block = frontmatterBlock(source);

  if (!block) {
    return `---\nnovelos:\n  syncId: "${value}"\n---\n\n${source}`.trimEnd();
  }

  const lines = block.body.split(/\r?\n/u);
  let novelOsIndex = -1;
  let syncIndex = -1;
  let novelOsIndent = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const top = /^(\s*)novelos:\s*$/u.exec(line);
    if (top && top[1].length === 0) {
      novelOsIndex = index;
      novelOsIndent = top[1].length;
      continue;
    }
    if (novelOsIndex >= 0) {
      const sync = /^(\s+)syncId:\s*(.*)$/u.exec(line);
      if (sync && sync[1].length > novelOsIndent) {
        syncIndex = index;
        break;
      }
      if (/^\S/u.test(line) && line.trim()) break;
    }
  }

  if (syncIndex >= 0) {
    lines[syncIndex] = `  syncId: "${value}"`;
  } else if (novelOsIndex >= 0) {
    lines.splice(novelOsIndex + 1, 0, `  syncId: "${value}"`);
  } else {
    const flatIndex = lines.findIndex((line) =>
      /^novelosSyncId:\s*/u.test(line.trim()),
    );
    if (flatIndex >= 0) {
      lines[flatIndex] = `novelosSyncId: "${value}"`;
    } else {
      lines.push('novelos:', `  syncId: "${value}"`);
    }
  }

  return `---\n${lines.join('\n')}\n---${source.slice(block.end)}`;
}

export function stripNovelOsSyncId(content) {
  const source = normalizeMarkdown(content);
  const block = frontmatterBlock(source);
  if (!block) return source;

  const lines = block.body.split(/\r?\n/u);
  const output = [];
  let inNovelOs = false;
  let novelOsHasOtherFields = false;
  let novelOsHeaderIndex = -1;

  for (const line of lines) {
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
    if (/^novelosSyncId:\s*/u.test(line.trim())) continue;
    output.push(line);
  }

  if (inNovelOs && !novelOsHasOtherFields && novelOsHeaderIndex >= 0) {
    output.splice(novelOsHeaderIndex, 1);
  }

  const body = output.join('\n').replace(/\n{3,}/gu, '\n\n').trim();
  const rest = source.slice(block.end);
  if (!body) return rest.replace(/^\s+/u, '');
  return `---\n${body}\n---${rest}`;
}

export function isSafeWorkspacePath(value) {
  const normalized = String(value).replaceAll('\\', '/');
  if (!normalized || normalized.includes('\0')) return false;
  const segments = normalized.split('/');
  return segments.every(
    (segment) =>
      segment &&
      segment !== '.' &&
      segment !== '..' &&
      !segment.includes(':'),
  );
}


export function mapIdeaStatus(status) {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'ADOPTED') return 'USED';
  if (normalized === 'CANDIDATE') return 'CONSIDERED';
  if (normalized === 'PARKED') return 'ARCHIVED';
  if (normalized === 'REJECTED') return 'REJECTED';
  if (['INBOX', 'ACTIVE', 'CONSIDERED', 'USED', 'ARCHIVED'].includes(normalized)) {
    return normalized;
  }
  return 'INBOX';
}

function frontmatterBlock(content) {
  const source = String(content);
  if (!source.startsWith('---\n') && !source.startsWith('---\r\n')) return null;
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

function cleanSyncId(value) {
  const cleaned = unquote(String(value).trim());
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    cleaned,
  )
    ? cleaned.toLowerCase()
    : null;
}

function unquote(value) {
  return String(value).replace(/^['"]|['"]$/gu, '');
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}
