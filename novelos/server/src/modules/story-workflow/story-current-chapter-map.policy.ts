import {
  currentApprovedArcOutlineByVersionId,
  currentArcOutlineRoleViolation,
  evaluateOutlineSufficiency,
  isOutlineRoutingSource,
  isUsableStoryDocument,
  selectCurrentOutline,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import {
  validateOutlineDocumentRole,
  type OutlineRefinementReference,
  type OutlineUnit,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';

type CurrentDocumentRow = {
  document: {
    id: string;
    slug?: string;
    document_type: string;
    metadata_json: Record<string, unknown> | null;
  };
  version: {
    id: string;
    version_number: number;
    status: string;
    content_md: string;
    content_json: Record<string, unknown> | null;
    knowledge_version?: number;
    created_at?: string;
  };
};

export function selectCurrentChapterMapRows<T extends CurrentDocumentRow>(
  rows: T[],
): T[] {
  const activeOutline = selectCurrentOutline(rows);
  return rows
    .filter(({ document }) => document.document_type === 'CHAPTER_OUTLINE')
    .filter(({ version }) => version.status === 'APPROVED')
    .filter(isUsableStoryDocument)
    .filter(({ document }) => !isOutlineRoutingSource(document.metadata_json))
    .filter((row) => {
      const content = row.version.content_json ?? {};
      const metadata = row.document.metadata_json ?? {};
      const exactSourceVersions = [
        metadata.sourceOutlineVersionId,
        metadata.outlineVersionId,
        content.sourceOutlineVersionId,
        content.outlineVersionId,
      ]
        .filter(
          (value): value is string =>
            typeof value === 'string' && Boolean(value.trim()),
        )
        .map((value) => value.trim());

      // Scrum may have several approved, chapter-ready arc branches. Count every
      // exact-source, approved map; do not discard siblings when a later arc wins
      // the single globally-selected active-outline slot.
      if (exactSourceVersions.length) {
        if (exactSourceVersions.some((id) => id !== exactSourceVersions[0]))
          return false;
        const source = currentApprovedArcOutlineByVersionId(
          rows,
          exactSourceVersions[0],
        );
        return Boolean(
          source &&
          evaluateOutlineSufficiency(source).readyForChapterMap &&
          !currentArcOutlineRoleViolation(rows, source.version.id) &&
          chapterMapUnitsReachArcSource(
            rows,
            source.version.id,
            Number(content.resolutionLevel),
            content.outlineUnits,
            content.refinesFrom,
          ),
        );
      }
      // Legacy maps without an exact source retain the previous single-CURRENT
      // behavior. They must never become a cross-branch default.
      return Boolean(
        activeOutline &&
        activeOutline.version.status === 'APPROVED' &&
        evaluateOutlineSufficiency(activeOutline).readyForChapterMap &&
        followsCurrentOutline(row, activeOutline),
      );
    })
    .filter((row) => chapterNumbersFromMapRow(row).length > 0);
}

export function currentChapterNumbers<T extends CurrentDocumentRow>(
  rows: T[],
): Set<number> {
  const result = new Set<number>();
  for (const row of selectCurrentChapterMapRows(rows)) {
    for (const chapter of chapterNumbersFromMapRow(row)) result.add(chapter);
  }
  return result;
}

export function selectAiCurrentChapterMapRows<T extends CurrentDocumentRow>(
  rows: T[],
): T[] {
  return rows
    .filter(({ document }) => document.document_type === 'CHAPTER_OUTLINE')
    .filter(({ version }) => version.status === 'APPROVED')
    .filter(isUsableStoryDocument)
    .filter(({ document }) => !isOutlineRoutingSource(document.metadata_json))
    .filter((row) => {
      const sourceVersions = [
        row.document.metadata_json?.sourceOutlineVersionId,
        row.document.metadata_json?.outlineVersionId,
        row.version.content_json?.sourceOutlineVersionId,
        row.version.content_json?.outlineVersionId,
      ]
        .filter(
          (value): value is string =>
            typeof value === 'string' && Boolean(value.trim()),
        )
        .map((versionId) => versionId.trim());
      if (
        !sourceVersions.length ||
        sourceVersions.some((versionId) => versionId !== sourceVersions[0])
      ) {
        return false;
      }
      const source = currentApprovedArcOutlineByVersionId(
        rows,
        sourceVersions[0],
      );
      const sourceLevel = Number(source?.version.content_json?.resolutionLevel);
      const mapLevel = Number(row.version.content_json?.resolutionLevel);
      const validLevelRelation =
        Number.isInteger(mapLevel) &&
        mapLevel <= 7 &&
        (mapLevel > sourceLevel || (sourceLevel === 7 && mapLevel === 7));
      return Boolean(
        source &&
        Number.isInteger(sourceLevel) &&
        sourceLevel >= 1 &&
        sourceLevel <= 7 &&
        validLevelRelation &&
        !currentArcOutlineRoleViolation(rows, source.version.id) &&
        // An explicitly approved chapter map with exact source/version and
        // verified refinement ancestry is itself the chapter-ready decision.
        // The source ARC's earlier self-assessment may still say it needs
        // refinement, which must not veto the approved downstream map.
        chapterMapUnitsReachArcSource(
          rows,
          source.version.id,
          mapLevel,
          row.version.content_json?.outlineUnits,
          row.version.content_json?.refinesFrom,
        ) &&
        chapterNumbersFromAiMapRow(row).length > 0,
      );
    });
}

export function currentAiChapterNumbers<T extends CurrentDocumentRow>(
  rows: T[],
): Set<number> {
  const result = new Set<number>();
  for (const row of selectAiCurrentChapterMapRows(rows)) {
    for (const chapter of chapterNumbersFromAiMapRow(row)) result.add(chapter);
  }
  return result;
}

export function currentAiChapterMapRowsForChapter<T extends CurrentDocumentRow>(
  rows: T[],
  chapterNumber: number,
): T[] {
  return selectAiCurrentChapterMapRows(rows).filter((row) =>
    chapterNumbersFromAiMapRow(row).includes(chapterNumber),
  );
}

export function chapterMapUnitsReachArcSource<T extends CurrentDocumentRow>(
  rows: T[],
  sourceVersionId: string,
  childLevel: number,
  units: unknown,
  documentRefinements: unknown,
): boolean {
  const source = currentApprovedArcOutlineByVersionId(rows, sourceVersionId);
  const sourceLevel = Number(source?.version.content_json?.resolutionLevel);
  const maxDepthPackaging = sourceLevel === 7 && childLevel === 7;
  if (
    !source ||
    !Number.isInteger(sourceLevel) ||
    (!maxDepthPackaging && sourceLevel >= childLevel) ||
    !Array.isArray(units) ||
    units.length === 0
  )
    return false;
  const expectedParentLevel = maxDepthPackaging ? 7 : childLevel - 1;
  // Ancestry walks resolve each link by NODE identity (document id/slug +
  // stableId + level). A stored sourceVersionId is audit-only and never
  // selects the parent: the parent is always the node's current approved
  // version. (The map's own source binding — sourceOutlineVersionId, which
  // selects the source row above — is a separate mechanism and is unchanged.)
  const byDocument = new Map<string, T>(
    rows
      .filter(
        ({ document, version }) =>
          ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(document.document_type) &&
          version.status === 'APPROVED',
      )
      .filter(isUsableStoryDocument)
      .flatMap((row) => [
        [row.document.id, row] as const,
        ...(row.document.slug ? [[row.document.slug, row] as const] : []),
      ]),
  );
  const references = (value: unknown): OutlineRefinementReference[] | null =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 500 &&
    value.every((item) => asObject(item) !== null)
      ? (value as OutlineRefinementReference[])
      : null;
  const reachesSource = (
    reference: OutlineRefinementReference,
    level: number,
  ): boolean => {
    if (
      typeof reference.outlineId !== 'string' ||
      !reference.outlineId.trim() ||
      typeof reference.stableId !== 'string' ||
      !reference.stableId.trim() ||
      reference.resolutionLevel !== level ||
      level < sourceLevel
    )
      return false;
    // NOTE: a stored sourceVersionId, when present, is ignored here — see
    // the byDocument map above.
    const parent = byDocument.get(reference.outlineId);
    if (
      !parent ||
      Number(parent.version.content_json?.resolutionLevel) !== level
    )
      return false;
    if (
      parent.document.document_type === 'ARC_OUTLINE' &&
      validateOutlineDocumentRole(
        'ARC_OUTLINE',
        parent.version.content_json?.outlineUnits,
        parent.version.content_json,
        parent.version.content_md,
      )
    )
      return false;
    const parentUnit = Array.isArray(parent.version.content_json?.outlineUnits)
      ? parent.version.content_json.outlineUnits.find(
          (item) => asObject(item)?.stableId === reference.stableId,
        )
      : null;
    const unit = asObject(parentUnit);
    if (!unit) return false;
    if (level === sourceLevel) return parent.document.id === source.document.id;
    const ancestors = references(
      unit.refinesFrom ?? parent.version.content_json?.refinesFrom,
    );
    return (
      ancestors !== null &&
      ancestors.every((ancestor) => reachesSource(ancestor, level - 1))
    );
  };
  const documentReferences = references(documentRefinements);
  if (!documentReferences) return false;
  return (units as OutlineUnit[]).every((unit) => {
    const item = asObject(unit);
    if (!item || typeof item.stableId !== 'string' || !item.stableId.trim())
      return false;
    const parents =
      item.refinesFrom === undefined
        ? documentReferences
        : references(item.refinesFrom);
    return (
      parents !== null &&
      parents.every((parent) => reachesSource(parent, expectedParentLevel))
    );
  });
}

export function currentChapterMapRowsForChapter<T extends CurrentDocumentRow>(
  rows: T[],
  chapterNumber: number,
): T[] {
  return selectCurrentChapterMapRows(rows).filter((row) =>
    chapterNumbersFromMapRow(row).includes(chapterNumber),
  );
}

export function chapterMapStableIdsForChapter(
  row: CurrentDocumentRow,
  chapterNumber: number,
): string[] {
  const content = row.version.content_json ?? {};
  const units = Array.isArray(content.outlineUnits)
    ? content.outlineUnits
        .map(asObject)
        .filter((unit): unit is Record<string, unknown> => unit !== null)
    : [];
  const stableIds = new Set(
    units
      .map((unit) => unit.stableId)
      .filter(
        (id): id is string => typeof id === 'string' && Boolean(id.trim()),
      ),
  );
  const unitBindings = units.filter(
    (unit) => positiveChapter(unit.chapterNumber ?? unit.chapter) !== null,
  );
  const boundUnits = new Set(
    unitBindings
      .filter(
        (unit) =>
          positiveChapter(unit.chapterNumber ?? unit.chapter) === chapterNumber,
      )
      .map((unit) => String(unit.stableId)),
  );

  const chapterMap = asObject(content.chapterMap);
  const chapterRows = [
    content.rows,
    content.chapters,
    content.chapterMap,
    chapterMap?.rows,
  ]
    .filter(Array.isArray)
    .flatMap((items) =>
      items
        .map(asObject)
        .filter((item): item is Record<string, unknown> => item !== null),
    );
  const rowBindings = chapterRows.filter(
    (item) => chapterRowStableIds(item).length > 0,
  );
  const boundRows = new Set(
    rowBindings
      .filter(
        (item) =>
          positiveChapter(item.chapterNumber ?? item.chapter) === chapterNumber,
      )
      .flatMap(chapterRowStableIds),
  );

  if (unitBindings.length || rowBindings.length) {
    return [...stableIds].filter(
      (id) =>
        (!unitBindings.length || boundUnits.has(id)) &&
        (!rowBindings.length || boundRows.has(id)),
    );
  }

  // A one-chapter document can own all its units. A multi-chapter document
  // needs an explicit per-chapter binding; guessing would let AI use another
  // chapter's approved node as prose lineage.
  const chapters = chapterNumbersFromAiMapRow(row);
  return chapters.length === 1 && chapters[0] === chapterNumber
    ? [...stableIds]
    : [];
}

function chapterRowStableIds(row: Record<string, unknown>): string[] {
  const values = [
    row.stableId,
    row.outlineStableId,
    row.outlineUnitStableId,
    ...(Array.isArray(row.outlineUnitStableIds)
      ? row.outlineUnitStableIds
      : []),
  ];
  return [
    ...new Set(
      values
        .filter(
          (value): value is string =>
            typeof value === 'string' && Boolean(value.trim()),
        )
        .map((value) => value.trim()),
    ),
  ];
}

function positiveChapter(value: unknown): number | null {
  const chapter = Number(value);
  return Number.isInteger(chapter) && chapter > 0 ? chapter : null;
}

function followsCurrentOutline(
  mapRow: CurrentDocumentRow,
  outlineRow: CurrentDocumentRow,
): boolean {
  const metadata = mapRow.document.metadata_json ?? {};
  const content = mapRow.version.content_json ?? {};
  const explicitOutlineVersion = [
    metadata.sourceOutlineVersionId,
    metadata.outlineVersionId,
    content.sourceOutlineVersionId,
    content.outlineVersionId,
  ].find((value) => typeof value === 'string' && value.trim());

  if (typeof explicitOutlineVersion === 'string') {
    return explicitOutlineVersion.trim() === outlineRow.version.id;
  }

  const mapKnowledge = positiveNumber(mapRow.version.knowledge_version);
  const outlineKnowledge = positiveNumber(outlineRow.version.knowledge_version);
  if (
    mapKnowledge !== null &&
    outlineKnowledge !== null &&
    mapKnowledge < outlineKnowledge
  ) {
    return false;
  }

  const mapCreated = timestamp(mapRow.version.created_at);
  const outlineCreated = timestamp(outlineRow.version.created_at);
  if (
    mapCreated !== null &&
    outlineCreated !== null &&
    mapCreated < outlineCreated
  ) {
    return false;
  }
  return true;
}

function chapterNumbersFromAiMapRow(row: CurrentDocumentRow): number[] {
  const content = row.version.content_json ?? {};
  const structured = new Set<number>();
  collectObjectRows(structured, content.rows);
  collectObjectRows(structured, content.chapters);
  collectObjectRows(structured, content.chapterMap);
  collectObjectRows(structured, asObject(content.chapterMap)?.rows);
  if (structured.size) return [...structured].sort((a, b) => a - b);
  if (
    content.rows !== undefined ||
    content.chapters !== undefined ||
    content.chapterMap !== undefined
  )
    return [];

  addChapterNumber(structured, content.chapterNumber);
  addChapterNumber(structured, content.chapter);
  collectObjectRows(structured, content.outlineUnits);
  if (structured.size) return [...structured].sort((a, b) => a - b);
  return chapterNumbersFromMapRow(row);
}

function chapterNumbersFromMapRow(row: CurrentDocumentRow): number[] {
  const numbers = new Set<number>();
  addChapterNumber(numbers, row.document.metadata_json?.chapterNumber);
  addChapterNumber(numbers, row.version.content_json?.chapterNumber);
  addChapterNumber(numbers, row.version.content_json?.chapter);

  collectObjectRows(numbers, row.version.content_json?.rows);
  collectObjectRows(numbers, row.version.content_json?.chapters);
  collectObjectRows(numbers, row.version.content_json?.chapterMap);
  const nestedMap = asObject(row.version.content_json?.chapterMap);
  collectObjectRows(numbers, nestedMap?.rows);

  const content = row.version.content_md ?? '';
  for (const match of content.matchAll(
    /^#{2,5}\s+(?:chương|chapter)\s*0*(\d{1,5})\b/gimu,
  )) {
    addChapterNumber(numbers, match[1]);
  }
  collectChapterTableNumbers(numbers, content);

  const metadataSourcePath = row.document.metadata_json?.sourcePath;
  const sourcePath = (
    typeof metadataSourcePath === 'string' ? metadataSourcePath : ''
  ).replaceAll('\\', '/');
  if (/^canon\/06-danh-sach-chuong\//iu.test(sourcePath)) {
    const name = sourcePath.split('/').pop() ?? '';
    const match = /(?:^|[_-])0*(\d{1,5})(?:[_-]|\.md$)/iu.exec(name);
    if (match) addChapterNumber(numbers, match[1]);
  }

  return [...numbers].sort((a, b) => a - b);
}

function collectChapterTableNumbers(
  target: Set<number>,
  content: string,
): void {
  const lines = String(content).split(/\r?\n/u);
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (!/^\s*\|/u.test(lines[index])) continue;
    if (!/^\s*\|?\s*:?-{3,}/u.test(lines[index + 1])) continue;
    const headers = tableCells(lines[index]).map(normalize);
    const chapterIndex = headers.findIndex((value) =>
      ['chuong', 'chapter', 'stt'].includes(value),
    );
    if (chapterIndex < 0) continue;
    for (let row = index + 2; row < lines.length; row += 1) {
      if (!/^\s*\|/u.test(lines[row])) break;
      const cells = tableCells(lines[row]);
      addChapterNumber(
        target,
        String(cells[chapterIndex] ?? '').match(/\d{1,5}/u)?.[0],
      );
    }
  }
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/u, '')
    .replace(/\|$/u, '')
    .split('|')
    .map((value) => value.trim().replace(/^\*\*|\*\*$/gu, ''));
}

function collectObjectRows(target: Set<number>, value: unknown): void {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    const row = asObject(item);
    if (!row) continue;
    addChapterNumber(target, row.chapterNumber ?? row.chapter);
  }
}

function addChapterNumber(target: Set<number>, value: unknown): void {
  const chapter = Number(value);
  if (Number.isInteger(chapter) && chapter > 0) target.add(chapter);
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function positiveNumber(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function timestamp(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalize(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .replace(/[\s*_]+/gu, ' ')
    .trim()
    .toLowerCase();
}
