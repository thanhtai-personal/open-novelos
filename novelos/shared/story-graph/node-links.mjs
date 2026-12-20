const RESOURCE_KINDS = new Set(["idea", "research", "skill", "style"]);

function dataOf(node) {
  return node?.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {};
}

function ids(value) {
  return Array.isArray(value)
    ? [...new Set(value.filter((id) => typeof id === "string" && id.trim()))]
    : [];
}

function relationField(target) {
  if (target?.kind === "character" || target?.kind === "character-collection") return "characters";
  if (target?.kind === "motif") return "motifs";
  if (RESOURCE_KINDS.has(target?.kind)) return "resources";
  return "canons";
}

function appendId(data, field, id) {
  if (!Array.isArray(data[field])) data[field] = [];
  if (!data[field].includes(id)) data[field].push(id);
}

function linkKey(edge) {
  return JSON.stringify([edge.kind, edge.scope ?? null, edge.role ?? null]);
}

function detailKey(edge) {
  return JSON.stringify([edge.kind, edge.to]);
}

function edgeDetails(edge) {
  const { id: _id, kind: _kind, from: _from, to: _to,
    scope: _scope, role: _role, ...details } = edge;
  return details;
}

function storedDetails(data, kind, to) {
  const details = data.linkDetails;
  if (!details || typeof details !== "object" || Array.isArray(details)) return {};
  const direct = details[detailKey({ kind, to })];
  if (direct) return direct;
  for (const [key, value] of Object.entries(details)) {
    try {
      const identity = JSON.parse(key);
      if (identity[0] === kind && identity[1] === to) return value;
    } catch { /* ignore malformed legacy metadata */ }
  }
  return {};
}

export function isProjectedNodeEdge(edge) {
  return Boolean(edge?.from && edge?.to);
}

export function updateNodeLink(nodes, edge, remove = false) {
  const source = nodes.find((node) => node.id === edge.from);
  const target = nodes.find((node) => node.id === edge.to);
  if (!source || !target) return false;
  const data = dataOf(source);
  const finish = () => {
    const current = dataOf(source);
    const details = { ...(current.linkDetails && typeof current.linkDetails === "object" && !Array.isArray(current.linkDetails)
      ? current.linkDetails : {}) };
    const key = detailKey(edge);
    if (remove) delete details[key];
    else if (Object.keys(edgeDetails(edge)).length) details[key] = edgeDetails(edge);
    source.data = { ...current, ...(Object.keys(details).length ? { linkDetails: details } : {}) };
    if (!Object.keys(details).length) delete source.data.linkDetails;
    return true;
  };
  if (edge.kind === "sequence_next" && (edge.scope ?? edge.role) === source.kind
    && ["outline", "chapter"].includes(source.kind)) {
    if (remove) {
      if (data.next === edge.to) source.data = { ...data, next: null };
    } else source.data = { ...data, next: edge.to };
    return finish();
  }
  if (source.kind === "outline" && edge.kind === "outline_parent") {
    if (remove) {
      if (data.parentId === edge.to) source.data = { ...data, parentId: null };
    } else source.data = { ...data, parentId: edge.to };
    return finish();
  }
  let field = null;
  if (source.kind === "outline" && ["outline_character_appears", "outline_links_canon", "outline_uses_resource"].includes(edge.kind)) {
    field = relationField(target);
  } else if (source.kind === "chapter" && ["chapter_uses_canon", "chapter_uses_resource"].includes(edge.kind)) {
    field = relationField(target);
  } else if (source.kind === "chapter" && edge.kind === "chapter_uses_outline") field = "outlines";
  else if (source.kind === "chapter" && edge.kind === "chapter_candidate_outline") field = "candidateOutlines";
  if (!field) {
    const key = linkKey(edge);
    const links = { ...(data.links ?? {}) };
    const values = ids(links[key]);
    links[key] = remove ? values.filter((id) => id !== edge.to) : ids([...values, edge.to]);
    source.data = { ...data, links };
    return finish();
  }
  const values = ids(data[field]);
  source.data = { ...data, [field]: remove ? values.filter((id) => id !== edge.to) : ids([...values, edge.to]) };
  return finish();
}

export function removeNodeReferences(nodes, targetId) {
  for (const node of nodes) {
    const data = dataOf(node);
    const next = { ...data };
    if (next.next === targetId) next.next = null;
    if (next.parentId === targetId) next.parentId = null;
    for (const field of ["characters", "canons", "motifs", "resources", "outlines", "candidateOutlines"]) {
      if (Array.isArray(next[field])) next[field] = ids(next[field]).filter((id) => id !== targetId);
    }
    if (next.links && typeof next.links === "object" && !Array.isArray(next.links)) {
      next.links = Object.fromEntries(Object.entries(next.links)
        .map(([key, value]) => [key, ids(value).filter((id) => id !== targetId)]));
    }
    node.data = next;
  }
}

/** Import old graph edges once. Existing node fields win when both forms exist. */
export function embedNodeLinks(nodes, edges = []) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const declaredFields = new Map(nodes.map((node) => [node.id, new Set(Object.keys(dataOf(node)))]));
  const output = nodes.map((node) => {
    const data = { ...dataOf(node) };
    if (node.kind !== "outline" && node.kind !== "chapter") return { ...node, data };
    data.next = typeof data.next === "string" && data.next.trim() ? data.next : data.next === null ? null : undefined;
    for (const field of ["characters", "canons", "motifs", "resources"]) {
      if (data[field] !== undefined) data[field] = ids(data[field]);
    }
    return { ...node, data };
  });
  const targetById = new Map(output.map((node) => [node.id, node]));
  for (const edge of edges) {
    const source = targetById.get(edge.from);
    const target = byId.get(edge.to);
    if (!source || !target) continue;
    const data = source.data;
    let handled = false;
    if (edge.kind === "sequence_next" && (edge.scope ?? edge.role) === source.kind
      && ["outline", "chapter"].includes(source.kind)) {
      if (data.next === undefined) data.next = edge.to;
      handled = true;
    } else if (edge.kind === "outline_parent" && source.kind === "outline") {
      if (data.parentId === undefined) data.parentId = edge.to;
      handled = true;
    } else if (source.kind === "outline" && ["outline_character_appears", "outline_links_canon", "outline_uses_resource"].includes(edge.kind)) {
      const field = relationField(target);
      if (!declaredFields.get(source.id)?.has(field)) appendId(data, field, edge.to);
      handled = true;
    } else if (source.kind === "chapter" && ["chapter_uses_canon", "chapter_uses_resource"].includes(edge.kind)) {
      const field = relationField(target);
      if (!declaredFields.get(source.id)?.has(field)) appendId(data, field, edge.to);
      handled = true;
    } else if (source.kind === "chapter" && ["chapter_uses_outline", "chapter_candidate_outline"].includes(edge.kind)) {
      const field = edge.kind === "chapter_uses_outline" ? "outlines" : "candidateOutlines";
      if (!declaredFields.get(source.id)?.has(field)) appendId(data, field, edge.to);
      handled = true;
    }
    if (!handled) {
      const key = linkKey(edge);
      const links = { ...(data.links ?? {}) };
      if (!Object.hasOwn(links, key)) links[key] = [];
      if (!declaredFields.get(source.id)?.has("links")) links[key] = ids([...ids(links[key]), edge.to]);
      data.links = links;
    }
    const details = edgeDetails(edge);
    if (Object.keys(details).length) {
      const linkDetails = { ...(data.linkDetails ?? {}) };
      if (!Object.hasOwn(linkDetails, detailKey(edge))) linkDetails[detailKey(edge)] = details;
      data.linkDetails = linkDetails;
    }
  }
  for (const node of output) {
    if (node.kind !== "outline" && node.kind !== "chapter") continue;
    if (node.data.next === undefined) node.data.next = null;
    for (const field of ["characters", "canons", "motifs", "resources"]) {
      if (node.data[field] === undefined) node.data[field] = [];
    }
  }
  return output;
}

/** Graph edges are a view of node IDs, never independently persisted state. */
export function projectNodeLinks(nodes) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = [];
  const add = (kind, from, to, scope, role) => {
    if (!byId.has(to) || from === to) return;
    const source = byId.get(from);
    const details = storedDetails(dataOf(source), kind, to);
    edges.push({
      ...details,
      id: `node-link:${kind}:${from}:${to}:${scope ?? ""}:${role ?? ""}`,
      kind, from, to,
      ...(scope ? { scope } : {}),
      ...(role ? { role } : {}),
    });
  };
  for (const node of nodes) {
    const data = dataOf(node);
    if (data.links && typeof data.links === "object" && !Array.isArray(data.links)) {
      for (const [key, targets] of Object.entries(data.links)) {
        let identity;
        try { identity = JSON.parse(key); } catch { continue; }
        if (!Array.isArray(identity) || identity.length !== 3 || typeof identity[0] !== "string") continue;
        for (const id of ids(targets)) add(identity[0], node.id, id, identity[1], identity[2]);
      }
    }
    if (node.kind !== "outline" && node.kind !== "chapter") continue;
    if (typeof data.next === "string" && byId.get(data.next)?.kind === node.kind) {
      add("sequence_next", node.id, data.next, node.kind);
    }
    if (node.kind === "outline" && typeof data.parentId === "string" && byId.get(data.parentId)?.kind === "outline") {
      add("outline_parent", node.id, data.parentId, "outline", "hierarchy");
    }
    for (const [field, kind] of [
      ["characters", node.kind === "outline" ? "outline_character_appears" : "chapter_uses_canon"],
      ["canons", node.kind === "outline" ? "outline_links_canon" : "chapter_uses_canon"],
      ["motifs", node.kind === "outline" ? "outline_uses_resource" : "chapter_uses_resource"],
      ["resources", node.kind === "outline" ? "outline_uses_resource" : "chapter_uses_resource"],
    ]) {
      for (const id of ids(data[field])) {
        const target = byId.get(id);
        add(kind, node.id, id, node.kind === "outline" ? "outline" : undefined,
          node.kind === "outline" ? target?.kind : undefined);
      }
    }
    if (node.kind === "chapter") {
      for (const id of ids(data.outlines)) add("chapter_uses_outline", node.id, id);
      for (const id of ids(data.candidateOutlines)) add("chapter_candidate_outline", node.id, id);
    }
  }
  return edges;
}
