function normalizedNodeIds(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map((value) => String(value ?? '').trim())
    .filter(Boolean))];
}

export function requireApprovedOutlineNodes({ operation = 'AI operation', outlineGraph, outlineNodeIds } = {}) {
  const selectedIds = normalizedNodeIds(outlineNodeIds);
  if (!selectedIds.length) {
    throw new Error(`AI_WORKFLOW_BLOCKED: ${operation} requires at least one current approved outline node.`);
  }

  const nodesById = new Map((outlineGraph?.nodes ?? [])
    .map((node) => [String(node?.id ?? '').trim(), node])
    .filter(([id]) => Boolean(id)));
  const readyIds = new Set(normalizedNodeIds(outlineGraph?.readyNodeIds));
  const missingIds = selectedIds.filter((id) => !nodesById.has(id));
  if (missingIds.length) {
    throw new Error(`AI_WORKFLOW_BLOCKED: ${operation} references missing outline node(s): ${missingIds.join(', ')}.`);
  }

  const unapprovedIds = selectedIds.filter((id) =>
    !readyIds.has(id) || !['APPROVED', 'APPROVED_TO_SOURCE', 'APPROVED_CHAPTER_DERIVED']
      .includes(String(nodesById.get(id)?.status ?? '').trim().toUpperCase()));
  if (unapprovedIds.length) {
    throw new Error(`AI_WORKFLOW_BLOCKED: ${operation} requires current approved outline node(s): ${unapprovedIds.join(', ')}.`);
  }

  return selectedIds;
}
