const CONTEXT_MARKER =
  /<!--\s*NOVELOS-CONTEXT:\s*([\s\S]*?)\s*-->/giu;
export function parseMarkdownFields(content) {
  const fields = {};
  const pattern = /\*\*([^*\n:]{1,100}):\*\*\s*(?:`([^`\n]+)`|([^\n]+))/gu;
  for (const match of content.matchAll(pattern)) {
    const label = match[1].trim();
    const value = cleanInlineValue(match[2] || match[3] || '');
    if (!label || !value || fields[label] !== undefined) continue;
    fields[label] = value;
  }
  return fields;
}
export function parseSourceSemantics(content, title = '') {
  const fields = parseMarkdownFields(content);
  const sourceStatus = firstValue(
    fields.Status,
    fields['Trạng thái'],
    fields['Trạng thái canon'],
  );
  const normalized = normalizeText(sourceStatus || title);
  const inactive =
    /\bdeprecated\b|\barchived\b|\bnon-current\b|\bretired\b|non-canon|khong con (?:la )?source|khong con quyen current|da nghi huu/u.test(
      normalized,
    );
  const draft =
    !inactive &&
    /\bdraft\b|chua khoa|chua duoc .*goi thanh tuyen|du phong|con option cho tac gia xac nhan|author_review_pending|review pending/u.test(
      normalized,
    );
  return {
    sourceStatus,
    lifecycleStatus: inactive ? 'SUPERSEDED' : draft ? 'DRAFT' : 'APPROVED',
    authority: inactive ? 'ARCHIVE' : inferAuthority(content, fields),
    isCurrent: !inactive && !draft,
    fields,
  };
}
export function parseDocumentContent(content, classification, sourceRef, title) {
  const visibleContent = filterGptVisibleMarkdown(content);
  const semantics = parseSourceSemantics(content, title);
  const base = {
    schemaVersion: 1,
    source: sourceDescriptor(sourceRef, semantics),
    fields: parseMarkdownFields(visibleContent),
  };
  if (classification.type === 'TIMELINE') {
    return {
      ...base,
      timeline: parseMarkdownTables(visibleContent),
    };
  }
  if (
    classification.type === 'ARC_OUTLINE' ||
    classification.type === 'CHAPTER_OUTLINE'
  ) {
    return {
      ...base,
      outline: {
        level: outlineLevel(sourceRef, title, content),
        isPrimary: isPrimaryOutline(sourceRef, title, semantics),
        nodes: parseOutlineNodes(visibleContent),
      },
    };
  }
  return base;
}
export function parseEntityData(content, classification, sourceRef, title) {
  const visibleContent = filterGptVisibleMarkdown(content);
  const canonicalName =
    classification.type === 'ARTIFACT' && title.includes(',')
      ? title.split(',')[0].trim()
      : title;
  const publicFields = parseMarkdownFields(visibleContent);
  const allFields = parseMarkdownFields(content);
  const privateFields = Object.fromEntries(
    Object.entries(allFields).filter(
      ([key, value]) => publicFields[key] !== value,
    ),
  );
  const contextSegments = parseContextSegments(content);
  const data = {
    schemaVersion: 1,
    name: canonicalName,
    aliases: listField(publicFields, ['Bí danh', 'Tên khác', 'Danh xưng']),
    role: firstField(publicFields, ['Vai trò CURRENT', 'Vai trò', 'Chức năng']),
    faction: firstField(publicFields, ['Phe / thế lực', 'Phe', 'Thế lực', 'Nhóm']),
    species: firstField(publicFields, ['Chủng tộc', 'Phân loại']),
    origin: firstField(publicFields, ['Xuất thân', 'Nguồn gốc', 'Nền']),
    cultivationRealm: firstField(publicFields, [
      'Cảnh giới',
      'Tu vi',
      'Cảnh giới đề xuất',
    ]),
    cultivationSystem: firstField(publicFields, [
      'Đạo chủ tu',
      'Công pháp chủ',
      'Chủ tu',
      'Hướng tu / quyền năng',
    ]),
    relationships: sectionBullets(visibleContent, /quan hệ|relationship/iu),
    capabilities: sectionBullets(
      visibleContent,
      /năng lực|quyền năng|công pháp|sở trường|capabilit/iu,
    ),
    fields: publicFields,
    _source: {
      ref: sourceRef,
      nodeType: firstField(allFields, ['Loại node']) || null,
      semanticOwner:
        firstField(allFields, ['Quyền sở hữu semantic']) || null,
    },
    _epistemic: {
      restrictedSegments: contextSegments
        .filter((segment) => segment.policy.authorOnly)
        .map(({ policy }) => policy),
    },
  };
  if (Object.keys(privateFields).length) {
    data._author = { fields: privateFields };
  }
  return compactObject(data);
}
export function parseContextSegments(content) {
  const matches = [...content.matchAll(CONTEXT_MARKER)];
  if (!matches.length) {
    return [{ content, policy: defaultPolicy() }];
  }
  const segments = [];
  let cursor = 0;
  let policy = defaultPolicy();
  for (const match of matches) {
    const index = match.index ?? 0;
    if (index > cursor) {
      segments.push({ content: content.slice(cursor, index), policy });
    }
    policy = parseContextPolicy(match[1]);
    cursor = index + match[0].length;
  }
  if (cursor < content.length) {
    segments.push({ content: content.slice(cursor), policy });
  }
  return segments.filter((segment) => segment.content.length > 0);
}
export function filterGptVisibleMarkdown(content, options = {}) {
  const chapterNumber = Number.isFinite(options.chapterNumber)
    ? Number(options.chapterNumber)
    : null;
  return parseContextSegments(content)
    .filter(({ policy }) => {
      if (policy.authorOnly) return false;
      if (
        policy.availableFromChapter !== null &&
        chapterNumber !== null &&
        chapterNumber < policy.availableFromChapter
      ) {
        return false;
      }
      return true;
    })
    .map(({ content: segment }) => segment)
    .join('')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}
export function publicStructuredData(value) {
  if (Array.isArray(value)) return value.map(publicStructuredData);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.startsWith('_'))
      .map(([key, child]) => [key, publicStructuredData(child)]),
  );
}
export function parseMarkdownTables(content) {
  const lines = content.split(/\r?\n/u);
  const tables = [];
  let heading = '';
  for (let index = 0; index < lines.length; index += 1) {
    const headingMatch = /^(#{1,6})\s+(.+)$/u.exec(lines[index]);
    if (headingMatch) heading = headingMatch[2].trim();
    if (!isTableRow(lines[index]) || !isSeparatorRow(lines[index + 1] || '')) {
      continue;
    }
    const headers = splitTableRow(lines[index]);
    const rows = [];
    index += 2;
    while (index < lines.length && isTableRow(lines[index])) {
      const cells = splitTableRow(lines[index]);
      rows.push(
        Object.fromEntries(
          headers.map((header, cellIndex) => [
            header || `column_${cellIndex + 1}`,
            cells[cellIndex] || '',
          ]),
        ),
      );
      index += 1;
    }
    index -= 1;
    tables.push({ heading, rows });
  }
  return tables;
}
function parseOutlineNodes(content) {
  const matches = [
    ...content.matchAll(
      /^#{2,4}\s+\[OUTLINE-NODE:([^\]]+)\]\s*(.*)$/gmu,
    ),
  ];
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? content.length;
    const body = content.slice(start, end);
    const fields = parseMarkdownFields(body);
    return compactObject({
      id: match[1].trim(),
      title: match[2].trim(),
      type: firstField(fields, ['Type']),
      status: firstField(fields, ['Status']),
      parent: firstField(fields, ['Parent']),
      previous: firstField(fields, ['Previous']),
      next: firstField(fields, ['Next']),
      summary: firstField(fields, ['Summary']),
      storyPromise: firstField(fields, ['Story promise']),
      childIntent: firstField(fields, ['Child intent']),
      chapterizationGate: firstField(fields, ['Chapterization gate']),
    });
  });
}
function outlineLevel(sourceRef, title, content) {
  const haystack = `${sourceRef} ${title} ${content.slice(0, 500)}`;
  const match =
    /(?:level[\s_-]*|outline[\s_-]*level[\s_-]*)([123])\b/iu.exec(haystack) ||
    /(?:^|[/_-])0([123])0[_-]outline/iu.exec(sourceRef);
  return match ? Number(match[1]) : null;
}
function isPrimaryOutline(sourceRef, title, semantics) {
  if (!semantics.isCurrent) return false;
  const normalized = normalizeText(`${sourceRef} ${title}`);
  return (
    /outline.level.1/u.test(normalized) ||
    /010.outline.level.1/u.test(normalized) ||
    /spine/u.test(String(semantics.fields.Resolution || '').toLowerCase())
  );
}
function parseContextPolicy(raw) {
  const policy = defaultPolicy();
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.split('=');
    const value = rest.join('=').trim();
    const normalizedKey = key.trim();
    if (normalizedKey === 'authorOnly') {
      policy.authorOnly = value.toLowerCase() === 'true';
    } else if (normalizedKey === 'availableFromChapter') {
      policy.availableFromChapter = positiveInteger(value);
    } else if (normalizedKey === 'povRevealFromChapter') {
      policy.povRevealFromChapter = positiveInteger(value);
    }
  }
  return policy;
}
function defaultPolicy() {
  return {
    authorOnly: false,
    availableFromChapter: null,
    povRevealFromChapter: null,
  };
}
function sourceDescriptor(sourceRef, semantics) {
  return {
    ref: sourceRef,
    status: semantics.sourceStatus || null,
    authority: semantics.authority,
    isCurrent: semantics.isCurrent,
  };
}
function inferAuthority(content, fields) {
  const explicit = [
    fields['Quyền sở hữu semantic'],
    fields.Status,
    fields['Trạng thái'],
    fields['Trạng thái canon'],
  ]
    .filter(Boolean)
    .join(' ');
  const normalized = normalizeText(explicit || content.slice(0, 1000));
  if (/source of truth|owner duy nhat|owner current|active owner|hard canon/u.test(normalized)) {
    return 'OWNER';
  }
  if (
    /reference|registry|projection|supporting|non-owner|\bindex\b|\bnotes\b|tham khao/u.test(
      normalized,
    )
  ) {
    return 'REFERENCE';
  }
  return 'CANON';
}
function sectionBullets(content, headingPattern) {
  const lines = content.split(/\r?\n/u);
  const values = [];
  let activeLevel = null;
  for (const line of lines) {
    const heading = /^(#{2,6})\s+(.+)$/u.exec(line);
    if (heading) {
      const level = heading[1].length;
      if (headingPattern.test(heading[2])) {
        activeLevel = level;
      } else if (activeLevel !== null && level <= activeLevel) {
        activeLevel = null;
      }
      continue;
    }
    if (activeLevel === null) continue;
    const bullet = /^\s*[-*]\s+(.+)$/u.exec(line);
    if (bullet) values.push(cleanInlineValue(bullet[1]));
    if (values.length >= 40) break;
  }
  return values;
}
function listField(fields, labels) {
  const value = firstField(fields, labels);
  if (!value) return [];
  return value
    .split(/[,;|]/u)
    .map((entry) => cleanInlineValue(entry))
    .filter(Boolean);
}
function firstField(fields, labels) {
  for (const label of labels) {
    const value = fields[label];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}
function firstValue(...values) {
  return values.find((value) => typeof value === 'string' && value.trim()) || '';
}
function cleanInlineValue(value) {
  return String(value)
    .replace(/\s+<!--[\s\S]*?-->/gu, '')
    .replace(/^\s+|\s+$/gu, '')
    .replace(/^`|`$/gu, '');
}
function normalizeText(value) {
  return String(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase();
}
function positiveInteger(value) {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
function isTableRow(line) {
  return /^\s*\|.*\|\s*$/u.test(line);
}
function isSeparatorRow(line) {
  return /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/u.test(line);
}
function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\||\|$/gu, '')
    .split('|')
    .map((cell) => cell.trim());
}
function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, child]) =>
        child !== null &&
        child !== undefined &&
        child !== '' &&
        !(Array.isArray(child) && child.length === 0),
    ),
  );
}
