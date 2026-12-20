import {
  embedNodeLinks, projectNodeLinks, removeNodeReferences, updateNodeLink,
} from '@novelos/root/shared/story-graph/node-links.mjs';

const SOURCE_SCHEMA = "story-graph-source/v1";
const SOURCE_PATH = /^story-graph\/(nodes|edges)\/[^/]+\.json$/;

function requiredText(value, code) {
  const text = String(value ?? "").normalize("NFC").trim();
  if (!text) throw new Error(code);
  return text;
}

function jsonObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function normalizeNode(raw, sourceFile, previous) {
  const id = requiredText(raw?.id, "STORY_GRAPH_NODE_ID_REQUIRED");
  const baseProvenance = jsonObject(previous?.provenance);
  return {
    id,
    kind: requiredText(raw?.kind, "STORY_GRAPH_NODE_KIND_REQUIRED"),
    subtype: String(raw?.subtype ?? "").normalize("NFC").trim(),
    label: requiredText(raw?.label, "STORY_GRAPH_NODE_LABEL_REQUIRED"),
    status: String(raw?.status ?? "").normalize("NFC").trim(),
    provenance: {
      ...baseProvenance,
      ...(previous ? {} : { sourceFile }),
      editorSourceFile: sourceFile,
    },
    data: jsonObject(raw?.data),
  };
}

function normalizeEdge(raw) {
  const source = jsonObject(raw);
  const edge = {
    id: requiredText(source.id, "STORY_GRAPH_EDGE_ID_REQUIRED"),
    kind: requiredText(source.kind, "STORY_GRAPH_EDGE_KIND_REQUIRED"),
    from: requiredText(source.from, "STORY_GRAPH_EDGE_SOURCE_REQUIRED"),
    to: requiredText(source.to, "STORY_GRAPH_EDGE_TARGET_REQUIRED"),
  };
  if (edge.from === edge.to) throw new Error("STORY_GRAPH_SELF_EDGE_FORBIDDEN");
  const scope = String(source.scope ?? "").normalize("NFC").trim();
  const role = String(source.role ?? "").normalize("NFC").trim();
  const {
    id: _id, kind: _kind, from: _from, to: _to,
    scope: _scope, role: _role,
    ...extension
  } = source;
  return {
    ...extension,
    ...edge,
    ...(scope ? { scope } : {}),
    ...(role ? { role } : {}),
  };
}

function declaredRelationField(edge, target) {
  if (edge.kind === 'sequence_next') return 'next';
  if (edge.kind === 'outline_parent') return 'parentId';
  if (edge.kind === 'chapter_uses_outline') return 'outlines';
  if (edge.kind === 'chapter_candidate_outline') return 'candidateOutlines';
  if (['outline_links_canon', 'outline_character_appears', 'outline_uses_resource',
    'chapter_uses_canon', 'chapter_uses_resource'].includes(edge.kind)) {
    if (['character', 'character-collection'].includes(target?.kind)) return 'characters';
    if (target?.kind === 'motif') return 'motifs';
    if (['idea', 'research', 'skill', 'style'].includes(target?.kind)) return 'resources';
    return 'canons';
  }
  return 'links';
}

export function isStoryGraphSourcePath(relative) {
  return SOURCE_PATH.test(String(relative ?? "").replaceAll("\\", "/"));
}

export function parseStoryGraphSourceRecord(relative, content) {
  const sourceFile = String(relative ?? "").replaceAll("\\", "/");
  const match = sourceFile.match(SOURCE_PATH);
  if (!match) throw new Error(`STORY_GRAPH_SOURCE_PATH_INVALID: ${sourceFile}`);
  let record;
  try { record = JSON.parse(String(content ?? "")); }
  catch { throw new Error(`STORY_GRAPH_SOURCE_JSON_INVALID: ${sourceFile}`); }
  if (record?.schemaVersion !== SOURCE_SCHEMA) throw new Error(`STORY_GRAPH_SOURCE_SCHEMA_INVALID: ${sourceFile}`);
  const expectedEntity = match[1] === "nodes" ? "node" : "edge";
  if (record.entity !== expectedEntity) throw new Error(`STORY_GRAPH_SOURCE_ENTITY_INVALID: ${sourceFile}`);
  if (record.operation !== "upsert" && record.operation !== "delete") {
    throw new Error(`STORY_GRAPH_SOURCE_OPERATION_INVALID: ${sourceFile}`);
  }
  const id = record.operation === "upsert" ? record[expectedEntity]?.id : record.id;
  requiredText(id, expectedEntity === "node" ? "STORY_GRAPH_NODE_ID_REQUIRED" : "STORY_GRAPH_EDGE_ID_REQUIRED");
  return { ...record, sourceFile };
}

export function applyStoryGraphSourceEdits(base, records = []) {
  const nodeById = new Map(embedNodeLinks(base?.nodes ?? [], base?.edges ?? [])
    .map((node) => [String(node.id), node]));
  const edgeById = new Map((base?.edges ?? []).map((edge) => [String(edge.id), { ...edge }]));
  const deletedNodeIds = new Set();
  const editedNodeFields = new Map();
  const nodeOwnsLink = (edge) => editedNodeFields.get(edge.from)?.has(
    declaredRelationField(edge, nodeById.get(edge.to))
  );

  for (const record of records ?? []) {
    if (record?.schemaVersion !== SOURCE_SCHEMA || record?.entity !== "node") continue;
    const sourceFile = requiredText(record.sourceFile, "STORY_GRAPH_SOURCE_FILE_REQUIRED");
    if (record.operation === "delete") {
      const id = requiredText(record.id, "STORY_GRAPH_NODE_ID_REQUIRED");
      nodeById.delete(id);
      deletedNodeIds.add(id);
      continue;
    }
    if (record.operation !== "upsert") throw new Error("STORY_GRAPH_SOURCE_OPERATION_INVALID");
    const id = requiredText(record.node?.id, "STORY_GRAPH_NODE_ID_REQUIRED");
    nodeById.set(id, normalizeNode(record.node, sourceFile, nodeById.get(id)));
    editedNodeFields.set(id, new Set(Object.keys(jsonObject(record.node?.data))));
    deletedNodeIds.delete(id);
  }

  for (const [id, edge] of edgeById) {
    if (deletedNodeIds.has(edge.from) || deletedNodeIds.has(edge.to)) edgeById.delete(id);
  }

  for (const record of records ?? []) {
    if (record?.schemaVersion !== SOURCE_SCHEMA || record?.entity !== "edge") continue;
    requiredText(record.sourceFile, "STORY_GRAPH_SOURCE_FILE_REQUIRED");
    if (record.operation === "delete") {
      const id = requiredText(record.id, "STORY_GRAPH_EDGE_ID_REQUIRED");
      const old = edgeById.get(id);
      if (old && !nodeOwnsLink(old)) updateNodeLink([...nodeById.values()], old, true);
      edgeById.delete(id);
      continue;
    }
    if (record.operation !== "upsert") throw new Error("STORY_GRAPH_SOURCE_OPERATION_INVALID");
    const edge = normalizeEdge(record.edge);
    if (deletedNodeIds.has(edge.from) || deletedNodeIds.has(edge.to)) continue;
    if (!nodeById.has(edge.from)) throw new Error(`STORY_GRAPH_EDGE_SOURCE_NOT_FOUND: ${edge.from}`);
    if (!nodeById.has(edge.to)) throw new Error(`STORY_GRAPH_EDGE_TARGET_NOT_FOUND: ${edge.to}`);
    if (!nodeOwnsLink(edge)) updateNodeLink([...nodeById.values()], edge);
    edgeById.set(edge.id, edge);
  }

  for (const id of deletedNodeIds) removeNodeReferences([...nodeById.values()], id);

  return {
    nodes: [...nodeById.values()],
    edges: projectNodeLinks([...nodeById.values()]),
    deletedNodeIds: [...deletedNodeIds],
  };
}

export const STORY_GRAPH_SOURCE_SCHEMA = SOURCE_SCHEMA;
