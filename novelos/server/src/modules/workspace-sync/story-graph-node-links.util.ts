type NodeRow = { node_id: string; kind: string; data_json: unknown };
type EdgeRow = {
  edge_id: string;
  kind: string;
  from_node_id: string;
  to_node_id: string;
  scope: string | null;
  role: string | null;
  data_json: Record<string, unknown> | null;
};

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function ids(value: unknown): string[] {
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (id): id is string => typeof id === 'string' && Boolean(id.trim()),
          ),
        ),
      ]
    : [];
}

function targetField(
  kind: string,
): 'characters' | 'canons' | 'motifs' | 'resources' {
  if (kind === 'character' || kind === 'character-collection')
    return 'characters';
  if (kind === 'motif') return 'motifs';
  if (['idea', 'research', 'skill', 'style'].includes(kind)) return 'resources';
  return 'canons';
}

function linkKey(edge: Pick<EdgeRow, 'kind' | 'scope' | 'role'>) {
  return JSON.stringify([edge.kind, edge.scope, edge.role]);
}

function detailKey(kind: string, to: string) {
  return JSON.stringify([kind, to]);
}

function storedDetails(
  data: Record<string, unknown>,
  kind: string,
  to: string,
) {
  const details = object(data.linkDetails);
  if (details[detailKey(kind, to)]) return object(details[detailKey(kind, to)]);
  for (const [key, value] of Object.entries(details)) {
    try {
      const identity: unknown = JSON.parse(key);
      if (Array.isArray(identity) && identity[0] === kind && identity[1] === to)
        return object(value);
    } catch {
      /* ignore malformed legacy metadata */
    }
  }
  return {};
}

/** Older snapshots are imported in memory; node fields always take precedence. */
export function deriveGraphRelations<T extends NodeRow>(
  nodes: T[],
  legacyEdges: EdgeRow[] = [],
  preferNodes = true,
): {
  nodes: T[];
  edges: EdgeRow[];
} {
  const declared = new Map(
    nodes.map((node) => [
      node.node_id,
      new Set(Object.keys(object(node.data_json))),
    ]),
  );
  const output = nodes.map((node) => ({
    ...node,
    data_json: { ...object(node.data_json) },
  }));
  const byId = new Map(output.map((node) => [node.node_id, node]));
  for (const edge of legacyEdges) {
    const source = byId.get(edge.from_node_id);
    const target = byId.get(edge.to_node_id);
    if (!source || !target) continue;
    const data = object(source.data_json);
    let field: string | null = null;
    if (
      edge.kind === 'sequence_next' &&
      edge.scope === source.kind &&
      ['outline', 'chapter'].includes(source.kind)
    ) {
      if (!preferNodes || !declared.get(source.node_id)?.has('next'))
        data.next = edge.to_node_id;
    } else if (edge.kind === 'outline_parent' && source.kind === 'outline') {
      if (!preferNodes || !declared.get(source.node_id)?.has('parentId'))
        data.parentId = edge.to_node_id;
    } else {
      if (
        source.kind === 'outline' &&
        [
          'outline_character_appears',
          'outline_links_canon',
          'outline_uses_resource',
        ].includes(edge.kind)
      ) {
        field =
          edge.kind === 'outline_links_canon'
            ? 'canons'
            : targetField(target.kind);
      } else if (
        source.kind === 'chapter' &&
        ['chapter_uses_canon', 'chapter_uses_resource'].includes(edge.kind)
      ) {
        field = targetField(target.kind);
      } else if (
        source.kind === 'chapter' &&
        edge.kind === 'chapter_uses_outline'
      )
        field = 'outlines';
      else if (
        source.kind === 'chapter' &&
        edge.kind === 'chapter_candidate_outline'
      )
        field = 'candidateOutlines';
      if (field) {
        if (!preferNodes || !declared.get(source.node_id)?.has(field))
          data[field] = ids([...ids(data[field]), edge.to_node_id]);
      } else {
        const links = { ...object(data.links) };
        const key = linkKey(edge);
        if (!preferNodes || !declared.get(source.node_id)?.has('links'))
          links[key] = ids([...ids(links[key]), edge.to_node_id]);
        data.links = links;
      }
    }
    if (Object.keys(object(edge.data_json)).length) {
      const details = { ...object(data.linkDetails) };
      const key = detailKey(edge.kind, edge.to_node_id);
      if (!Object.hasOwn(details, key)) details[key] = edge.data_json;
      data.linkDetails = details;
    }
    source.data_json = data;
  }

  const edges: EdgeRow[] = [];
  const seen = new Set<string>();
  const add = (
    source: T,
    kind: string,
    to: string,
    scope: string | null = null,
    role: string | null = null,
  ) => {
    if (!byId.has(to) || source.node_id === to) return;
    const signature = JSON.stringify([source.node_id, kind, to, scope, role]);
    if (seen.has(signature)) return;
    seen.add(signature);
    const data = object(source.data_json);
    edges.push({
      edge_id: `node-link:${source.node_id}:${kind}:${to}:${scope ?? ''}:${role ?? ''}`,
      kind,
      from_node_id: source.node_id,
      to_node_id: to,
      scope,
      role,
      data_json: storedDetails(data, kind, to),
    });
  };
  for (const source of output) {
    const data = object(source.data_json);
    for (const [key, targets] of Object.entries(object(data.links))) {
      let identity: unknown;
      try {
        identity = JSON.parse(key);
      } catch {
        continue;
      }
      if (
        !Array.isArray(identity) ||
        identity.length !== 3 ||
        typeof identity[0] !== 'string'
      )
        continue;
      for (const to of ids(targets))
        add(
          source,
          identity[0],
          to,
          typeof identity[1] === 'string' ? identity[1] : null,
          typeof identity[2] === 'string' ? identity[2] : null,
        );
    }
    if (source.kind !== 'outline' && source.kind !== 'chapter') continue;
    if (typeof data.next !== 'string') data.next = null;
    // A semantic outline has its own sibling sequence. Do not project
    // stale cross-document next pointers from historical Cloud snapshots.
    if (source.kind === 'outline' && typeof data.next === 'string') {
      const target = byId.get(data.next);
      const targetData = object(target?.data_json);
      const sourceDocumentId =
        typeof data.documentId === 'string' ? data.documentId : null;
      const targetDocumentId =
        typeof targetData.documentId === 'string'
          ? targetData.documentId
          : null;
      if (
        target?.kind !== 'outline' ||
        (sourceDocumentId &&
          targetDocumentId &&
          sourceDocumentId !== targetDocumentId) ||
        (sourceDocumentId &&
          targetDocumentId &&
          (data.parentId ?? null) !== (targetData.parentId ?? null))
      ) {
        data.next = null;
      }
    }
    if (
      typeof data.next === 'string' &&
      byId.get(data.next)?.kind === source.kind
    ) {
      add(source, 'sequence_next', data.next, source.kind);
    }
    if (
      source.kind === 'outline' &&
      typeof data.parentId === 'string' &&
      byId.get(data.parentId)?.kind === 'outline'
    ) {
      add(source, 'outline_parent', data.parentId, 'outline', 'hierarchy');
    }
    for (const field of [
      'characters',
      'canons',
      'motifs',
      'resources',
    ] as const) {
      if (!Array.isArray(data[field])) data[field] = [];
      for (const to of ids(data[field])) {
        const kind =
          source.kind === 'chapter'
            ? field === 'motifs' || field === 'resources'
              ? 'chapter_uses_resource'
              : 'chapter_uses_canon'
            : field === 'characters'
              ? 'outline_character_appears'
              : field === 'canons'
                ? 'outline_links_canon'
                : 'outline_uses_resource';
        add(
          source,
          kind,
          to,
          source.kind === 'outline' ? 'outline' : null,
          source.kind === 'outline' ? (byId.get(to)?.kind ?? null) : null,
        );
      }
    }
    if (source.kind === 'chapter') {
      for (const to of ids(data.outlines))
        add(source, 'chapter_uses_outline', to);
      for (const to of ids(data.candidateOutlines))
        add(source, 'chapter_candidate_outline', to);
    }
    source.data_json = data;
  }
  return { nodes: output as T[], edges };
}
