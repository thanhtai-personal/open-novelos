import { excerpt } from '@server/root/modules/story-workflow/story-context-content.util';

// Builds the current outline tree (L1 → … → CHAPTER_OUTLINE) for one call.
// Input rows must already be the CURRENT outline owners selected by the
// outline workflow policies; this module only arranges them.

export const OUTLINE_TREE_NODE_LIMIT = 400;
const SUMMARY_MAX_CHARS = 200;

type OutlineRow = {
  document: {
    id: string;
    slug?: string;
    document_type: string;
    title?: string;
  };
  version: {
    id: string;
    status: string;
    content_json: Record<string, unknown> | null;
  };
};

type ChapterDocument = {
  id: string;
  title: string;
  metadata_json: Record<string, unknown> | null;
  current_raw_version_id?: string | null;
  current_edit_version_id?: string | null;
  current_public_version_id?: string | null;
};

export type OutlineTreeParentRef = {
  outlineId: string;
  stableId: string;
  sourceVersionId?: string;
  resolved: boolean;
};

export type OutlineTreeNode = {
  documentId: string;
  versionId: string;
  stableId: string | null;
  level: number | null;
  type: string;
  unitType?: string;
  title: string;
  status: string;
  order?: number;
  parentRef: OutlineTreeParentRef | null;
  summary?: string;
  children: OutlineTreeNode[];
};

export type OutlineTreeOptions = {
  rootStableId?: string;
  maxDepth?: number;
  includeSummaries?: boolean;
  // Filters return a flat node list; parents are still resolved on the full tree.
  levels?: number[];
  outlineTypes?: string[];
};

export function buildOutlineTree(
  rows: OutlineRow[],
  options: OutlineTreeOptions = {},
) {
  const includeSummaries = options.includeSummaries !== false;
  const documentIdByRef = new Map<string, string>();
  for (const { document } of rows) {
    documentIdByRef.set(document.id, document.id);
    if (document.slug) documentIdByRef.set(document.slug, document.id);
  }

  const nodes = new Map<string, OutlineTreeNode>();
  const parentKeys = new Map<string, string | null>();
  for (const row of rows) {
    const content = row.version.content_json ?? {};
    const level = Number.isInteger(content.resolutionLevel)
      ? (content.resolutionLevel as number)
      : null;
    const units = Array.isArray(content.outlineUnits)
      ? content.outlineUnits.filter(isRecord)
      : [];
    // Legacy outlines without structured units appear as one document node.
    const entries = units.length ? units : [null];
    for (const unit of entries) {
      const stableId =
        unit && typeof unit.stableId === 'string' ? unit.stableId : null;
      const key = nodeKey(row.document.id, stableId);
      const parent = parentOf(row, unit, content, documentIdByRef);
      parentKeys.set(key, parent?.key ?? null);
      nodes.set(key, {
        documentId: row.document.id,
        versionId: row.version.id,
        stableId,
        level,
        type: row.document.document_type,
        ...(unit && typeof unit.type === 'string'
          ? { unitType: unit.type }
          : {}),
        title: excerpt(
          stringOr(
            unit?.title,
            row.document.title ?? stableId ?? row.document.id,
          ),
          300,
        ),
        status: row.version.status,
        ...(unit && Number.isInteger(unit.order)
          ? { order: unit.order as number }
          : {}),
        parentRef: parent?.ref ?? null,
        ...(includeSummaries &&
        unit &&
        typeof unit.summary === 'string' &&
        unit.summary
          ? { summary: excerpt(unit.summary, SUMMARY_MAX_CHARS) }
          : {}),
        children: [],
      });
    }
  }

  const roots: OutlineTreeNode[] = [];
  for (const [key, node] of nodes) {
    const parentKey = parentKeys.get(key);
    const parent = parentKey ? nodes.get(parentKey) : undefined;
    if (node.parentRef) node.parentRef.resolved = Boolean(parent);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  for (const node of nodes.values()) node.children.sort(compareNodes);
  roots.sort(compareNodes);

  if (options.levels?.length || options.outlineTypes?.length) {
    const levels = new Set(options.levels ?? []);
    const types = new Set(options.outlineTypes ?? []);
    const matched = [...nodes.values()]
      .filter(
        (node) =>
          (!levels.size || (node.level !== null && levels.has(node.level))) &&
          (!types.size || types.has(node.type)),
      )
      .sort(compareNodes);
    return {
      mode: 'FLAT' as const,
      nodes: matched.slice(0, OUTLINE_TREE_NODE_LIMIT).map(withoutChildren),
      nodeCount: Math.min(matched.length, OUTLINE_TREE_NODE_LIMIT),
      totalNodeCount: nodes.size,
      truncated: matched.length > OUTLINE_TREE_NODE_LIMIT,
    };
  }

  const selected = options.rootStableId
    ? [...nodes.values()].filter(
        (node) => node.stableId === options.rootStableId,
      )
    : roots;
  let nodeCount = 0;
  let truncated = false;
  const limit = (
    node: OutlineTreeNode,
    depth: number,
  ): OutlineTreeNode | null => {
    if (nodeCount >= OUTLINE_TREE_NODE_LIMIT) {
      truncated = true;
      return null;
    }
    nodeCount += 1;
    const canDescend =
      options.maxDepth === undefined || depth < options.maxDepth;
    if (!canDescend && node.children.length) truncated = true;
    return {
      ...node,
      children: canDescend
        ? node.children.flatMap((child) => limit(child, depth + 1) ?? [])
        : [],
    };
  };
  const tree = selected.flatMap((node) => limit(node, 1) ?? []);
  return {
    mode: 'TREE' as const,
    tree,
    nodeCount,
    totalNodeCount: nodes.size,
    truncated,
    ...(options.rootStableId && !selected.length
      ? { rootNotFound: options.rootStableId }
      : {}),
  };
}

export function buildChapterIndex(documents: ChapterDocument[]) {
  return documents
    .map((document) => ({
      documentId: document.id,
      chapterNumber: Number(document.metadata_json?.chapterNumber),
      title: excerpt(document.title, 240),
      branches: [
        document.current_raw_version_id ? 'RAW' : null,
        document.current_edit_version_id ? 'EDIT' : null,
        document.current_public_version_id ? 'PUBLIC' : null,
      ].filter((branch): branch is string => branch !== null),
    }))
    .filter(({ chapterNumber }) => Number.isFinite(chapterNumber))
    .sort((left, right) => left.chapterNumber - right.chapterNumber);
}

function parentOf(
  row: OutlineRow,
  unit: Record<string, unknown> | null,
  content: Record<string, unknown>,
  documentIdByRef: Map<string, string>,
): { key: string; ref: OutlineTreeParentRef } | null {
  // parentId is same-document hierarchy; refinesFrom crosses documents.
  if (unit && typeof unit.parentId === 'string' && unit.parentId) {
    return {
      key: nodeKey(row.document.id, unit.parentId),
      ref: {
        outlineId: row.document.id,
        stableId: unit.parentId,
        resolved: false,
      },
    };
  }
  const references = unit?.refinesFrom ?? content.refinesFrom;
  const first = Array.isArray(references)
    ? references.find(isRecord)
    : undefined;
  if (
    !first ||
    typeof first.outlineId !== 'string' ||
    typeof first.stableId !== 'string'
  )
    return null;
  const documentId = documentIdByRef.get(first.outlineId) ?? first.outlineId;
  return {
    key: nodeKey(documentId, first.stableId),
    ref: {
      outlineId: documentId,
      stableId: first.stableId,
      ...(typeof first.sourceVersionId === 'string'
        ? { sourceVersionId: first.sourceVersionId }
        : {}),
      resolved: false,
    },
  };
}

function withoutChildren(node: OutlineTreeNode) {
  const flat: Partial<OutlineTreeNode> = { ...node };
  delete flat.children;
  return flat;
}

function nodeKey(documentId: string, stableId: string | null) {
  return `${documentId}:${stableId ?? ''}`;
}

function compareNodes(left: OutlineTreeNode, right: OutlineTreeNode) {
  return (
    (left.level ?? 0) - (right.level ?? 0) ||
    (left.order ?? Number.MAX_SAFE_INTEGER) -
      (right.order ?? Number.MAX_SAFE_INTEGER) ||
    left.title.localeCompare(right.title)
  );
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
