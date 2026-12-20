export type OutlineUnit = Record<string, unknown> & {
  stableId: string;
  type: string;
  title: string;
  order: number;
  parentId?: string | null;
};

export type OutlineRefinementReference = {
  outlineId: string;
  stableId: string;
  resolutionLevel: number;
  sourceVersionId?: string;
};

const MAX_OUTLINE_RESOLUTION_LEVEL = 7;

export type OutlineResolutionViolation = {
  code:
    | 'OUTLINE_RESOLUTION_OVERFLOW'
    | 'OUTLINE_RESOLUTION_UNDERSPECIFIED'
    | 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
  message: string;
  details: Record<string, unknown>;
};

export function validateOutlineDocumentRole(
  documentType: string,
  units: unknown,
  contentJson?: Record<string, unknown> | null,
  contentMd = '',
): OutlineResolutionViolation | null {
  if (documentType !== 'ARC_OUTLINE' || !Array.isArray(units)) return null;
  const chapterUnits: string[] = [];
  const internalTimelineUnitStableIds: string[] = [];
  const chapterFields = new Set([
    'chapter',
    'chapterid',
    'chapternumber',
    'chapterboundary',
    'chapters',
    'chapterlist',
    'chaptermap',
    'chapteroutline',
  ]);
  const detectedChapterFields = Object.keys(contentJson ?? {}).filter((key) =>
    chapterFields.has(
      key.replace(/[^a-z0-9]/giu, '').toLocaleLowerCase('en-US'),
    ),
  );
  const chapterHeadingInMarkdown =
    /^\s*#{1,6}\s*(?:chương|chuong|chapter)\s*0*\d+\b/imu.test(contentMd);
  for (const item of units) {
    if (!isObject(item)) continue;
    const stableId = text(item.stableId);
    const normalizedType = normalizeResolutionText(text(item.type)).replace(
      /[^a-z0-9]/gu,
      '',
    );
    const hasChapterField = Object.keys(item).some((key) =>
      chapterFields.has(
        key.replace(/[^a-z0-9]/giu, '').toLocaleLowerCase('en-US'),
      ),
    );
    const chapterIdentity =
      /(?:^|[-_.:])(?:ch|chapter|chuong)0*\d+(?:$|[-_.:])/iu.test(stableId);
    const chapterTitle = /^(?:chương|chuong|chapter)\s*0*\d+\b/iu.test(
      text(item.title),
    );
    if (
      normalizedType === 'chapter' ||
      hasChapterField ||
      chapterIdentity ||
      chapterTitle
    ) {
      chapterUnits.push(stableId || `unit-${chapterUnits.length + 1}`);
    }
    const hasInternalTimeline = Object.entries(item).some(
      ([key, value]) =>
        [
          'timeline',
          'internaltimeline',
          'chronology',
          'eventsequence',
          'chapterlist',
        ].includes(
          key.replace(/[^a-z0-9]/giu, '').toLocaleLowerCase('en-US'),
        ) &&
        (Array.isArray(value) || isObject(value)),
    );
    if (hasInternalTimeline) {
      internalTimelineUnitStableIds.push(
        stableId || `unit-${internalTimelineUnitStableIds.length + 1}`,
      );
    }
  }
  return chapterUnits.length ||
    detectedChapterFields.length ||
    chapterHeadingInMarkdown ||
    internalTimelineUnitStableIds.length
    ? {
        code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH',
        message:
          'Each ARC_OUTLINE node must remain one concise timeline milestone; nested timelines and chapter-shaped content belong in graph links or CHAPTER_OUTLINE.',
        details: {
          documentType,
          chapterUnitStableIds: chapterUnits,
          detectedChapterFields,
          chapterHeadingInMarkdown,
          internalTimelineUnitStableIds,
          requiredNextAction:
            'keep each arc node as one concise timeline milestone; use graph sequence/refinement links and a separate chapter outline instead of nested timelines or chapter lists',
        },
      }
    : null;
}

export function canonicalOutlineResolution(level: unknown) {
  if (
    !Number.isInteger(level) ||
    Number(level) < 1 ||
    Number(level) > MAX_OUTLINE_RESOLUTION_LEVEL
  ) {
    return null;
  }
  const resolutionLevel = Number(level);
  return {
    resolutionLevel,
    resolutionName:
      resolutionLevel === 1
        ? 'macro_story_direction'
        : 'semantic_refinement',
  };
}

export function validateOutlineResolution(
  level: number,
  units: unknown,
  companionText = '',
): OutlineResolutionViolation | null {
  if (!Array.isArray(units)) return null;
  if (level === 1) {
    const detailedKeys = new Set([
      'chapternumber',
      'chapterid',
      'chapterboundary',
      'scenenumber',
      'sceneorder',
      'mission',
      'missionsteps',
      'contractterms',
      'itemquantity',
      'batchquantity',
      'exactevidence',
      'clues',
      'routesequence',
      'stationsequence',
      'combatchoreography',
      'opponentpairing',
      'foreshadowplacement',
      'microbeats',
    ]);
    const detailedUnitIds: string[] = [];
    const markers = new Set<string>();
    for (const item of units) {
      if (!isObject(item)) continue;
      const stableId = text(item.stableId);
      const foundKeys = Object.keys(item).filter((key) =>
        detailedKeys.has(
          key.replace(/[^a-z0-9]/giu, '').toLocaleLowerCase('en-US'),
        ),
      );
      const label = normalizeResolutionText(
        [
          item.type,
          item.title,
          item.summary,
          ...Object.values(item).filter((value) => typeof value === 'string'),
        ]
          .filter((value): value is string => typeof value === 'string')
          .join(' '),
      );
      const textMarkers = [
        ['chapter_number', /\b(?:chuong|chapter)\s*(?:so\s*)?#?\d+\b/u],
        ['scene_order', /\b(?:canh|scene)\s*(?:so\s*)?#?\d+\b/u],
        [
          'exact_contract',
          /\b(?:dieu khoan cu the|exact contract terms|contract terms)\b/u,
        ],
        [
          'exact_evidence',
          /\b(?:bang chung cu the|exact evidence|exact clue|manh moi cu the)\b/u,
        ],
        [
          'route_sequence',
          /\b(?:tuyen duong|lo trinh|route sequence|station sequence)\s*[:=].{0,160}(?:->|→|;)/u,
        ],
        [
          'tournament_pairing',
          /\b(?:vong|round)\s*\d+.{0,100}\b(?:doi thu|vs\.?|dau voi)\b/u,
        ],
        [
          'micro_turn_sequence',
          /\b(?:micro beats|micro-turns|tung nhip hanh dong)\b/u,
        ],
        [
          'exact_item_batch',
          /\b\d+\s+(?:lo|dot|batch|batches)\s+(?:linh thach|vat pham|artifact|item)/u,
        ],
      ] as const;
      const unitMarkers = textMarkers
        .filter(([, pattern]) => pattern.test(label))
        .map(([name]) => name);
      for (const key of foundKeys) markers.add(`field:${key}`);
      for (const marker of unitMarkers) markers.add(marker);
      if (foundKeys.length || unitMarkers.length)
        detailedUnitIds.push(stableId || `unit-${detailedUnitIds.length + 1}`);
    }
    const normalizedCompanion = normalizeResolutionText(companionText);
    const documentMarkers = [
      ['chapter_number', /\b(?:chuong|chapter)\s*(?:so\s*)?#?\d+\b/u],
      ['scene_order', /\b(?:canh|scene)\s*(?:so\s*)?#?\d+\b/u],
      [
        'exact_contract',
        /\b(?:dieu khoan cu the|exact contract terms|contract terms)\b/u,
      ],
      [
        'exact_evidence',
        /\b(?:bang chung cu the|exact evidence|exact clue|manh moi cu the)\b/u,
      ],
      [
        'route_sequence',
        /\b(?:tuyen duong|lo trinh|route sequence|station sequence)\s*[:=].{0,160}(?:->|→|;)/u,
      ],
      [
        'tournament_pairing',
        /\b(?:vong|round)\s*\d+.{0,100}\b(?:doi thu|vs\.?|dau voi)\b/u,
      ],
      [
        'micro_turn_sequence',
        /\b(?:micro beats|micro-turns|tung nhip hanh dong)\b/u,
      ],
      [
        'exact_item_batch',
        /\b\d+\s+(?:lo|dot|batch|batches)\s+(?:linh thach|vat pham|artifact|item)/u,
      ],
    ] as const;
    for (const [name, pattern] of documentMarkers) {
      if (pattern.test(normalizedCompanion)) markers.add(name);
    }
    if (markers.size) {
      return {
        code: 'OUTLINE_RESOLUTION_OVERFLOW',
        message:
          'L1 may define broad story direction but cannot lock chapter-, scene-, mission-, clue-, route-, combat-, or tournament-level execution.',
        details: {
          resolutionLevel: 1,
          unitStableIds: detailedUnitIds,
          detectedMarkers: [...markers],
          suggestedResolutionLevel: 2,
          recoveryAction:
            'move concrete execution details to the matching later refinement level and keep this L1 decision broad',
        },
      };
    }
  }

  return null;
}

export function normalizeOutlineRefinements(
  value: unknown,
  childLevel: number,
  parentLevel = childLevel - 1,
): {
  references: OutlineRefinementReference[];
  error: string | null;
  code?: 'INVALID_REFINEMENT_LEVEL';
} {
  if (childLevel === 1) {
    if (
      value === undefined ||
      value === null ||
      (Array.isArray(value) && value.length === 0)
    ) {
      return { references: [], error: null };
    }
    return {
      references: [],
      error: 'L1 is a root resolution and cannot declare refinesFrom',
    };
  }

  if (!Number.isInteger(parentLevel) || parentLevel < 1 || parentLevel > 7) {
    return {
      references: [],
      error: `L${childLevel} requires a valid semantic parent level from L1 to L7`,
      code: 'INVALID_REFINEMENT_LEVEL',
    };
  }

  if (!Array.isArray(value) || value.length === 0) {
    return {
      references: [],
      error: `L${childLevel} requires explicit refinesFrom references to L${parentLevel} nodes`,
    };
  }
  if (value.length > 500) {
    return {
      references: [],
      error: 'refinesFrom cannot contain more than 500 references',
    };
  }

  const references: OutlineRefinementReference[] = [];
  const identities = new Set<string>();
  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return {
        references: [],
        error: `refinesFrom[${index}] must be an object with outlineId and stableId`,
      };
    }
    const outlineId = text(candidate.outlineId);
    const stableId = text(candidate.stableId);
    if (!outlineId || outlineId.length > 160) {
      return {
        references: [],
        error: `refinesFrom[${index}].outlineId must be 1–160 characters`,
      };
    }
    if (
      !stableId ||
      stableId.length > 160 ||
      !/^[\p{L}\p{N}][\p{L}\p{N}._:-]*$/u.test(stableId)
    ) {
      return {
        references: [],
        error: `refinesFrom[${index}].stableId must be a valid stable node ID`,
      };
    }
    // A supplied sourceVersionId is accepted for backward compatibility
    // but never used for resolution: a refinesFrom link names the parent
    // NODE (outlineId + stableId), and the server always resolves it to the
    // parent's current approved version at validation time. Pinning a version
    // in the link is a stale-data trap — the API surfaces proposal-snapshot
    // ids (contentVersionId) that the validator cannot resolve, while the
    // live version-row id is an internal detail no client should have to
    // know. The resolved version is recorded by the resolver for audit.
    const suppliedSourceVersionId = optionalText(candidate.sourceVersionId);
    if (
      candidate.sourceVersionId !== undefined &&
      !suppliedSourceVersionId
    ) {
      return {
        references: [],
        error: `refinesFrom[${index}].sourceVersionId must be text when supplied`,
      };
    }
    if (
      candidate.resolutionLevel !== undefined &&
      candidate.resolutionLevel !== parentLevel
    ) {
      return {
        references: [],
        error: `L${childLevel} can only refine L${parentLevel} nodes`,
        code: 'INVALID_REFINEMENT_LEVEL',
      };
    }
    const identity = `${outlineId}\u0000${stableId}`;
    if (identities.has(identity)) {
      return {
        references: [],
        error: `refinesFrom contains duplicate parent ${outlineId}:${stableId}`,
      };
    }
    identities.add(identity);
    references.push({
      outlineId,
      stableId,
      resolutionLevel: parentLevel,
    });
  }
  return { references, error: null };
}

export function validateOutlineUnits(value: unknown): string | null {
  if (!Array.isArray(value) || value.length === 0) {
    return 'outlineUnits must contain at least one structured unit';
  }
  if (value.length > 500)
    return 'outlineUnits cannot contain more than 500 units';

  const byId = new Map<string, Record<string, unknown>>();
  const orderKeys = new Set<string>();
  const foreshadowEndpointOwners = new Map<string, string>();
  for (const candidate of value) {
    if (!isObject(candidate)) return 'each outline unit must be an object';
    const stableId = text(candidate.stableId);
    const type = text(candidate.type);
    const title = text(candidate.title);
    const order = candidate.order;
    if (
      !stableId ||
      stableId.length > 160 ||
      !/^[\p{L}\p{N}][\p{L}\p{N}._:-]*$/u.test(stableId)
    ) {
      return 'each outline unit must have a stableId (1–160 letters, numbers, . _ : -)';
    }
    if (byId.has(stableId))
      return `duplicate outline unit stableId: ${stableId}`;
    if (!type || type.length > 40)
      return `outline unit ${stableId} must have a type`;
    if (!title || title.length > 300)
      return `outline unit ${stableId} must have a title`;
    if (typeof order !== 'number' || !Number.isInteger(order) || order < 1) {
      return `outline unit ${stableId} must have a positive integer order`;
    }
    const parentId = optionalText(candidate.parentId);
    if (
      candidate.parentId !== undefined &&
      candidate.parentId !== null &&
      typeof candidate.parentId !== 'string'
    ) {
      return `outline unit ${stableId} parentId must be text`;
    }
    if (parentId === stableId)
      return `outline unit ${stableId} cannot parent itself`;
    if (
      candidate.summary !== undefined &&
      typeof candidate.summary !== 'string'
    ) {
      return `outline unit ${stableId} summary must be text`;
    }
    if (
      candidate.references !== undefined &&
      !Array.isArray(candidate.references)
    ) {
      return `outline unit ${stableId} references must be an array`;
    }
    if (Array.isArray(candidate.references)) {
      if (candidate.references.length > 100)
        return `outline unit ${stableId} cannot have more than 100 references`;
      if (
        candidate.references.some(
          (reference) =>
            !isObject(reference) ||
            !text(reference.type) ||
            ![
              reference.id,
              reference.graphNodeId,
              reference.ownerId,
              reference.resourceId,
              reference.sourcePath,
              reference.ownerSourcePath,
            ].some((value) => Boolean(text(value))),
        )
      ) {
        return `outline unit ${stableId} references require type and a graph node, owner, resource, or source path`;
      }
      for (const reference of candidate.references) {
        if (!isObject(reference)) continue;
        const referenceType = text(reference.type)
          .toUpperCase()
          .replace(/[-\s]+/gu, '_');
        if (
          !['FORESHADOW_PLACEMENT', 'FORESHADOW_PAYOFF'].includes(referenceType)
        )
          continue;
        const referenceId = text(reference.id);
        const endpointKey = `${referenceType}\u0000${referenceId}`;
        const priorOwner = foreshadowEndpointOwners.get(endpointKey);
        if (priorOwner && priorOwner !== stableId) {
          return `foreshadow ${referenceId} ${referenceType} must attach to exactly one outline unit per resolution level (found ${priorOwner} and ${stableId})`;
        }
        foreshadowEndpointOwners.set(endpointKey, stableId);
      }
    }
    const orderKey = `${parentId ?? 'ROOT'}:${order}`;
    if (orderKeys.has(orderKey))
      return `outline units under ${parentId ?? 'ROOT'} have duplicate order ${order}`;
    orderKeys.add(orderKey);
    byId.set(stableId, candidate);
  }

  for (const [stableId, unit] of byId) {
    const parentId = optionalText(unit.parentId);
    if (parentId && !byId.has(parentId)) {
      return `outline unit ${stableId} references missing parent ${parentId}`;
    }
  }

  for (const stableId of byId.keys()) {
    const seen = new Set<string>();
    let current: string | null = stableId;
    while (current) {
      if (seen.has(current))
        return `outline unit hierarchy contains a cycle at ${current}`;
      seen.add(current);
      current = optionalText(byId.get(current)?.parentId) ?? null;
    }
  }

  return null;
}

export function normalizeOutlineUnits(value: unknown): OutlineUnit[] | null {
  if (validateOutlineUnits(value)) return null;
  return (value as Record<string, unknown>[])
    .map((unit) => ({
      ...unit,
      stableId: text(unit.stableId),
      type: text(unit.type),
      title: text(unit.title),
      order: Number(unit.order),
      ...(optionalText(unit.parentId)
        ? { parentId: optionalText(unit.parentId) }
        : { parentId: null }),
    }))
    .sort(
      (left, right) =>
        left.order - right.order || left.stableId.localeCompare(right.stableId),
    );
}

export function outlineUnitsDepth(units: OutlineUnit[]): number {
  const byId = new Map(units.map((unit) => [unit.stableId, unit]));
  const depthOf = (unit: OutlineUnit, path = new Set<string>()): number => {
    if (path.has(unit.stableId)) return 0;
    const nextPath = new Set(path).add(unit.stableId);
    const parentId = optionalText(unit.parentId);
    const parent = parentId ? byId.get(parentId) : undefined;
    return parent ? depthOf(parent, nextPath) + 1 : 1;
  };
  return Math.max(1, ...units.map((unit) => depthOf(unit)));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeResolutionText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/gu, 'd')
    .toLocaleLowerCase('en-US');
}

function optionalText(value: unknown): string | null {
  const normalized = text(value);
  return normalized || null;
}
