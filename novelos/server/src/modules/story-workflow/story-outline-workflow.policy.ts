import { validateOutlineDocumentRole } from '@server/root/modules/story-workflow/outline-semantic-structure.util';

type WorkflowDocumentRow = {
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

export type OutlineSufficiencyResult = {
  scopeId: string;
  depth: number;
  readyForChapterMap: boolean;
  missingResolution: string[];
  reasoningSummary: string;
};

const INVALID_CURRENT_STATUSES = new Set([
  'STALE',
  'OBSOLETE',
  'DEPRECATED',
  'SUPERSEDED',
  'REJECTED',
]);
const INVALID_ARTIFACT_ROLES = new Set(['BUG', 'TEST', 'BASE']);
const OUTLINE_INTEGRITY_BLOCKERS = new Set([
  'current_outline_missing',
  'major_named_event_owner_unverified',
  'selected_route_unresolved',
]);

export function isOutlineIntegrityBlocker(reason: string): boolean {
  return OUTLINE_INTEGRITY_BLOCKERS.has(reason);
}

export function selectCurrentOutline<T extends WorkflowDocumentRow>(
  rows: T[],
): T | null {
  return (
    lineageCurrentArcOutlineRows(rows).sort(compareCurrentArcOutlines)[0] ??
    null
  );
}

export function currentApprovedArcOutlines<T extends WorkflowDocumentRow>(
  rows: T[],
): T[] {
  return lineageCurrentArcOutlineRows(rows)
    .filter(({ version }) => version.status === 'APPROVED')
    .sort(compareCurrentArcOutlines);
}

export function currentApprovedArcOutlineByVersionId<
  T extends WorkflowDocumentRow,
>(rows: T[], versionId: string): T | null {
  return (
    currentApprovedArcOutlines(rows).find(
      ({ version }) => version.id === versionId,
    ) ?? null
  );
}

function currentArcOutlineRows<T extends WorkflowDocumentRow>(rows: T[]): T[] {
  return rows
    .filter(({ document }) => document.document_type === 'ARC_OUTLINE')
    .filter(isUsableStoryDocument)
    .filter(hasCurrentAuthority)
    .filter(({ document }) => !isOutlineRoutingSource(document.metadata_json));
}

/**
 * A higher-level outline is not CURRENT when its approved parent unit was
 * replaced. Keep the archived/orphaned row for history; exclude only its
 * projection as the active workflow branch. This matters for rolling Scrum:
 * a newly rebuilt L2/L3 branch must not be hidden by its former L5 descendants.
 *
 * Legacy outlines without structured refinement references remain readable,
 * while explicit refinesFrom links must resolve through APPROVED current owners.
 */
function lineageCurrentArcOutlineRows<T extends WorkflowDocumentRow>(
  rows: T[],
): T[] {
  const eligible = currentArcOutlineRows(rows);
  // Links resolve by NODE identity (document id/slug + stableId), never by
  // version: a stored sourceVersionId is audit-only. A version-pinned lookup
  // breaks the moment a parent is revised, because approval copies the new
  // content into the existing active version row while the proposal row id
  // (contentVersionId) is a frozen snapshot no live row carries.
  const approvedByDocument = new Map<string, T>();
  for (const row of eligible.filter(
    ({ version }) => version.status === 'APPROVED',
  )) {
    approvedByDocument.set(row.document.id, row);
    if (row.document.slug) approvedByDocument.set(row.document.slug, row);
  }
  const validCache = new Map<string, boolean>();

  const valid = (row: T, visiting: Set<string>): boolean => {
    const cached = validCache.get(row.version.id);
    if (cached !== undefined) return cached;
    if (visiting.has(row.version.id)) return false;
    const level = semanticResolutionLevel(row);
    if (level <= 1) {
      validCache.set(row.version.id, true);
      return true;
    }
    const content = row.version.content_json ?? {};
    const units = Array.isArray(content.outlineUnits)
      ? content.outlineUnits
      : [];
    const documentRefs = content.refinesFrom;
    const entries = units.length > 0 ? units : [content];
    const visited = new Set(visiting);
    visited.add(row.version.id);

    const referencesCurrentParent = (reference: unknown): boolean => {
      if (
        !reference ||
        typeof reference !== 'object' ||
        Array.isArray(reference)
      )
        return false;
      const ref = reference as Record<string, unknown>;
      if (
        typeof ref.outlineId !== 'string' ||
        !ref.outlineId ||
        typeof ref.stableId !== 'string' ||
        !ref.stableId ||
        (ref.resolutionLevel !== undefined && ref.resolutionLevel !== level - 1)
      )
        return false;
      // NOTE: a stored sourceVersionId, when present, is ignored here. It
      // records which version was current when the link was written (audit);
      // it never selects the parent — the parent is always the node's
      // current approved version.
      const parent = approvedByDocument.get(ref.outlineId);
      if (
        !parent ||
        semanticResolutionLevel(parent) !== level - 1 ||
        ![parent.document.id, parent.document.slug].includes(ref.outlineId)
      )
        return false;
      const parentUnits = parent.version.content_json?.outlineUnits;
      if (
        !Array.isArray(parentUnits) ||
        !parentUnits.some(
          (unit) =>
            unit &&
            typeof unit === 'object' &&
            !Array.isArray(unit) &&
            (unit as Record<string, unknown>).stableId === ref.stableId,
        )
      )
        return false;
      return valid(parent, visited);
    };

    const isCurrent = entries.every((entry) => {
      const unit =
        entry && typeof entry === 'object' && !Array.isArray(entry)
          ? (entry as Record<string, unknown>)
          : {};
      const refs = unit.refinesFrom ?? documentRefs;
      // Pre-structured legacy outlines have no recorded parent links.
      if (refs === undefined) return true;
      return (
        Array.isArray(refs) &&
        refs.length > 0 &&
        refs.every(referencesCurrentParent)
      );
    });
    validCache.set(row.version.id, isCurrent);
    return isCurrent;
  };

  return eligible.filter((row) => valid(row, new Set<string>()));
}

function compareCurrentArcOutlines(
  a: WorkflowDocumentRow,
  b: WorkflowDocumentRow,
): number {
  return (
    outlinePriorityValue(b.document.metadata_json) -
      outlinePriorityValue(a.document.metadata_json) ||
    semanticResolutionLevel(b) - semanticResolutionLevel(a) ||
    b.version.version_number - a.version.version_number
  );
}

/** Inspect legacy CURRENT data for AI use without hiding or modifying it for the author. */
export function currentArcOutlineRoleViolation<T extends WorkflowDocumentRow>(
  rows: T[],
  versionId?: string,
) {
  const current = versionId
    ? currentApprovedArcOutlineByVersionId(rows, versionId)
    : selectCurrentOutline(rows);
  if (!current || current.version.status !== 'APPROVED') return null;
  const content = current.version.content_json ?? {};
  return validateOutlineDocumentRole(
    'ARC_OUTLINE',
    Array.isArray(content.outlineUnits) ? content.outlineUnits : [],
    content,
    current.version.content_md,
  );
}

export function isUsableStoryDocument(row: WorkflowDocumentRow): boolean {
  return isStoryDocumentUsable(row, false);
}

export function isUsableCanonRoutingDocument(
  row: WorkflowDocumentRow,
): boolean {
  return isStoryDocumentUsable(row, true);
}

function isStoryDocumentUsable(
  row: WorkflowDocumentRow,
  includeRoutingSource: boolean,
): boolean {
  const versionStatus = normalizedToken(row.version.status);
  if (INVALID_CURRENT_STATUSES.has(versionStatus)) return false;

  const metadata = row.document.metadata_json ?? {};
  const workflowStatus = normalizedToken(
    metadata.workflowStatus ?? metadata.artifactStatus ?? metadata.status ?? '',
  );
  if (INVALID_CURRENT_STATUSES.has(workflowStatus)) return false;

  const sourceLifecycle = normalizedToken(
    metadata.sourceLifecycle ?? metadata.lifecycleStatus ?? '',
  );
  if (INVALID_CURRENT_STATUSES.has(sourceLifecycle)) return false;
  const sourceAuthority = normalizedToken(metadata.sourceAuthority ?? '');
  if (sourceAuthority === 'ARCHIVE' || sourceAuthority === 'REFERENCE') {
    return false;
  }
  if (hasExplicitInactiveStatus(row.version.content_md)) return false;
  if (!includeRoutingSource && isOutlineRoutingSource(metadata)) return false;

  if (
    metadata.stale === true ||
    metadata.deprecated === true ||
    metadata.superseded === true
  )
    return false;

  const artifactRole = normalizedToken(
    metadata.artifactRole ?? metadata.role ?? metadata.sourceKind ?? '',
  );
  return !INVALID_ARTIFACT_ROLES.has(artifactRole);
}

export function isCanonRoutingDocument(
  metadata: Record<string, unknown> | null,
): boolean {
  if (metadata?.canonRouting === true || metadata?.isCanonRouting === true)
    return true;
  const sourcePath = metadata?.sourcePath;
  const path = (typeof sourcePath === 'string' ? sourcePath : '')
    .replaceAll('\\', '/')
    .replace(/^\/+|\/+$/gu, '')
    .toLocaleLowerCase('en-US');
  return (
    path === 'canon/readme.md' ||
    path === 'index_tra_cuu_source.md' ||
    path === 'canon/index_tra_cuu_source.md' ||
    path === 'canon/05-dan-y/readme.md'
  );
}

export function evaluateOutlineSufficiency(
  row: WorkflowDocumentRow | null,
  scopeId = 'story',
): OutlineSufficiencyResult {
  if (!row) {
    return {
      scopeId,
      depth: 0,
      readyForChapterMap: false,
      missingResolution: ['current_outline_missing'],
      reasoningSummary: 'No valid current outline exists for the target scope.',
    };
  }

  const depth = semanticResolutionLevel(row);
  const explicit = explicitSufficiency(row.version.content_json);
  const reportedMissing = explicit
    ? [...explicit.missingResolution]
    : ['ai_sufficiency_assessment_required'];
  const integrityBlockers = reportedMissing.filter(isOutlineIntegrityBlocker);
  const semanticMissing = reportedMissing.filter(
    (reason) => !isOutlineIntegrityBlocker(reason),
  );

  if (
    explicit &&
    !explicit.readyForChapterMap &&
    semanticMissing.length === 0 &&
    integrityBlockers.length === 0
  ) {
    semanticMissing.push('semantic_refinement_required');
  }
  if (
    unverifiedMajorNamedEvents(row.version.content_md, row.version.content_json)
      .length
  ) {
    if (!integrityBlockers.includes('major_named_event_owner_unverified')) {
      integrityBlockers.push('major_named_event_owner_unverified');
    }
  }
  if (
    row.version.content_json?.routeSelectionRequired === true &&
    !selectedRouteVerified(row.version.content_json)
  ) {
    if (!integrityBlockers.includes('selected_route_unresolved')) {
      integrityBlockers.push('selected_route_unresolved');
    }
  }

  const maxDepthReached = depth >= 7;
  const aiSaysReady =
    explicit?.readyForChapterMap === true && semanticMissing.length === 0;
  const readyForChapterMap =
    integrityBlockers.length === 0 && (aiSaysReady || maxDepthReached);
  const missingResolution = readyForChapterMap
    ? []
    : [...new Set([...semanticMissing, ...integrityBlockers])];

  return {
    scopeId,
    depth,
    readyForChapterMap,
    missingResolution,
    reasoningSummary:
      integrityBlockers.length > 0
        ? `Outline has objective integrity blockers: ${integrityBlockers.join(', ')}.`
        : maxDepthReached
          ? `L7 is the maximum semantic refinement depth. Stop deepening and hand remaining partitioning, causal packaging, merging, and splitting to AI chapter-map construction. ${explicit?.reasoningSummary ?? ''}`.trim()
          : aiSaysReady
            ? (explicit?.reasoningSummary ??
              'AI assessed the current branch as sufficiently resolved for chapter mapping.')
            : (explicit?.reasoningSummary ??
              'AI must assess the current branch against live canon and story context before NovelOS decides whether to deepen or chapterize it.'),
  };
}

export function hasMajorNamedEvent(content: string): boolean {
  return detectMajorNamedEvents(content).length > 0;
}

export function detectMajorNamedEvents(content: string): string[] {
  const events = new Map<string, string>();
  const clauses = content.split(/[\n.!?;]+|:\s*/u);
  const namedEventPattern =
    /((?:[\p{L}\p{N}'’-]+\s+){0,3}(?:đại\s+hội|đại\s+tế|dai\s+hoi|dai\s+te))(?![\p{L}\p{N}])/giu;
  const genericEventPatterns = [
    /chiến\s+tranh/iu,
    /bí\s+cảnh\s+lớn/iu,
    /\bhistorical\s+reveal\b(?!\s+(?:policy|rule|guideline|template)\b)/iu,
  ];

  for (const clause of clauses) {
    for (const match of clause.matchAll(namedEventPattern)) {
      const event = canonicalDetectedMajorEvent(match[1]);
      events.set(normalize(event), event);
    }
    for (const pattern of genericEventPatterns) {
      const match = pattern.exec(clause);
      if (!match) continue;
      const event = match[0].trim();
      events.set(normalize(event), event);
    }
  }

  return [...events.values()];
}

function canonicalDetectedMajorEvent(value: string): string {
  const words = value.trim().split(/\s+/u).filter(Boolean);
  if (words.length >= 3) {
    const connector = normalize(words[words.length - 3]);
    if (['sau', 'truoc', 'hau'].includes(connector)) {
      return words.slice(-2).join(' ');
    }
  }
  return value.trim();
}

export function unverifiedMajorNamedEvents(
  content: string,
  contentJson: Record<string, unknown> | null,
): string[] {
  const events = detectMajorNamedEvents(content);
  const singular = objectValue(contentJson?.majorEventVerification);
  const rows = Array.isArray(contentJson?.majorEventVerifications)
    ? contentJson.majorEventVerifications
        .map(objectValue)
        .filter((row): row is Record<string, unknown> => row !== null)
    : [];
  return events.filter((event) => {
    if (events.length === 1 && singular && isVerifiedEventOwner(singular))
      return false;
    const matching = rows.find(
      (row) =>
        normalize(typeof row.name === 'string' ? row.name : '') ===
          normalize(event) ||
        normalize(typeof row.event === 'string' ? row.event : '') ===
          normalize(event),
    );
    if (matching) return !isVerifiedEventOwner(matching);
    return !(
      events.length === 1 &&
      rows.length === 1 &&
      isVerifiedEventOwner(rows[0])
    );
  });
}

export function majorEventsVerified(
  contentJson: Record<string, unknown> | null,
): boolean {
  const verification = contentJson?.majorEventVerification;
  if (
    verification &&
    typeof verification === 'object' &&
    !Array.isArray(verification)
  ) {
    return isVerifiedEventOwner(verification as Record<string, unknown>);
  }
  const rows = contentJson?.majorEventVerifications;
  return (
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.every((row) =>
      Boolean(
        row &&
        typeof row === 'object' &&
        !Array.isArray(row) &&
        isVerifiedEventOwner(row as Record<string, unknown>),
      ),
    )
  );
}

function isVerifiedEventOwner(value: Record<string, unknown>): boolean {
  if (value.verified !== true) return false;
  return ['ownerId', 'ownerDocumentId', 'ownerEntityId'].some(
    (key) => typeof value[key] === 'string' && value[key].trim().length > 0,
  );
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function explicitSufficiency(
  contentJson: Record<string, unknown> | null,
): Omit<OutlineSufficiencyResult, 'scopeId' | 'depth'> | null {
  const value = contentJson?.outlineSufficiency;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const result = value as Record<string, unknown>;
  if (typeof result.readyForChapterMap !== 'boolean') return null;
  return {
    readyForChapterMap: result.readyForChapterMap,
    missingResolution: Array.isArray(result.missingResolution)
      ? result.missingResolution.map(String).filter(Boolean)
      : [],
    reasoningSummary:
      typeof result.reasoningSummary === 'string'
        ? result.reasoningSummary
        : result.readyForChapterMap
          ? 'Outline explicitly marked chapter-ready.'
          : 'Outline explicitly requires more resolution.',
  };
}

function selectedRouteVerified(
  contentJson: Record<string, unknown> | null,
): boolean {
  return (
    typeof contentJson?.selectedRouteId === 'string' &&
    contentJson.selectedRouteId.trim().length > 0
  );
}

function semanticResolutionLevel(row: WorkflowDocumentRow): number {
  const metadata = row.document.metadata_json ?? {};
  const content = row.version.content_json ?? {};
  const raw = content.resolutionLevel ?? metadata.resolutionLevel;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 7 ? value : 1;
}

function outlinePriorityValue(
  metadata: Record<string, unknown> | null,
): number {
  const raw = metadata?.outlinePriority ?? metadata?.priority ?? 0;
  const value = Number(raw);
  return Number.isFinite(value) ? value : 0;
}

function normalize(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLowerCase();
}

function normalizedToken(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function hasCurrentAuthority(row: WorkflowDocumentRow): boolean {
  const authority = normalizedToken(
    row.document.metadata_json?.sourceAuthority ?? '',
  );
  return authority !== 'ARCHIVE' && authority !== 'REFERENCE';
}

export function isOutlineRoutingSource(
  metadata: Record<string, unknown> | null,
): boolean {
  const rawSourcePath = metadata?.sourcePath;
  const sourcePath = (typeof rawSourcePath === 'string' ? rawSourcePath : '')
    .replaceAll('\\', '/')
    .toLowerCase();
  return (
    /^canon\/05-dan-y\/(?:.*\/)?bug_base\.md$/u.test(sourcePath) ||
    /^canon\/06-danh-sach-chuong\/(?:.*\/)?readme\.md$/u.test(sourcePath)
  );
}

function hasExplicitInactiveStatus(content: string): boolean {
  const normalized = normalize(content).replace(/[`*_]/gu, '');
  const inactive =
    'deprecated|archived|non-current|retired|superseded|obsolete|rejected';
  return (
    new RegExp(
      '(?:^|\\n)\\s*(?:[-*]\\s*)?\\*{0,2}(?:status|trang thai(?: canon)?)\\*{0,2}\\s*:\\s*(?:' +
        inactive +
        ')\\b',
      'mu',
    ).test(normalized) ||
    new RegExp('^#{1,3}[^\\n]{0,160}\\b(?:' + inactive + ')\\b', 'mu').test(
      normalized,
    )
  );
}
