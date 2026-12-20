export function parseCloudOutlineUnitsDraft(draft) {
  let value;
  try {
    value = JSON.parse(String(draft ?? ""));
  } catch {
    return { units: null, error: "Outline units must be valid JSON." };
  }
  if (!Array.isArray(value) || value.length === 0) {
    return { units: null, error: "An active outline needs at least one structured unit." };
  }
  if (value.length > 500) return { units: null, error: "An outline cannot contain more than 500 units." };

  const byId = new Map();
  const orders = new Set();
  for (const unit of value) {
    if (!unit || typeof unit !== "object" || Array.isArray(unit)) {
      return { units: null, error: "Every outline unit must be an object." };
    }
    const stableId = typeof unit.stableId === "string" ? unit.stableId.trim() : "";
    const type = typeof unit.type === "string" ? unit.type.trim() : "";
    const title = typeof unit.title === "string" ? unit.title.trim() : "";
    if (!/^[\p{L}\p{N}][\p{L}\p{N}._:-]{0,159}$/u.test(stableId)) {
      return { units: null, error: "Each unit needs a stableId (1–160 letters, numbers, . _ : -)." };
    }
    if (byId.has(stableId)) return { units: null, error: `Duplicate stableId: ${stableId}.` };
    if (!type || type.length > 40) return { units: null, error: `Unit ${stableId} needs a type (max 40 characters).` };
    if (!title || title.length > 300) return { units: null, error: `Unit ${stableId} needs a title (max 300 characters).` };
    if (!Number.isInteger(unit.order) || unit.order < 1) {
      return { units: null, error: `Unit ${stableId} needs a positive integer order.` };
    }
    if (unit.parentId !== undefined && unit.parentId !== null && typeof unit.parentId !== "string") {
      return { units: null, error: `Unit ${stableId} parentId must be text.` };
    }
    const parentId = unit.parentId == null ? null : unit.parentId.trim();
    if (parentId === stableId) return { units: null, error: `Unit ${stableId} cannot parent itself.` };
    if (unit.summary !== undefined && typeof unit.summary !== "string") {
      return { units: null, error: `Unit ${stableId} summary must be text.` };
    }
    if (unit.references !== undefined && (!Array.isArray(unit.references) || unit.references.length > 100)) {
      return { units: null, error: `Unit ${stableId} references must be an array of at most 100 items.` };
    }
    if (Array.isArray(unit.references) && unit.references.some((reference) =>
      !reference || typeof reference !== "object" || typeof reference.type !== "string" || !reference.type.trim() ||
      ![reference.id, reference.graphNodeId, reference.ownerId, reference.resourceId, reference.sourcePath, reference.ownerSourcePath]
        .some((value) => typeof value === "string" && value.trim()),
    )) {
      return { units: null, error: `Unit ${stableId} references require type and a graph node, owner, resource, or source path.` };
    }
    const orderKey = `${parentId ?? "ROOT"}:${unit.order}`;
    if (orders.has(orderKey)) return { units: null, error: `Sibling order ${unit.order} is duplicated under ${parentId ?? "root"}.` };
    orders.add(orderKey);
    byId.set(stableId, { ...unit, stableId, type, title, order: unit.order, parentId });
  }

  for (const unit of byId.values()) {
    if (unit.parentId && !byId.has(unit.parentId)) {
      return { units: null, error: `Unit ${unit.stableId} references missing parent ${unit.parentId}.` };
    }
    const visited = new Set();
    let current = unit;
    while (current?.parentId) {
      if (visited.has(current.stableId)) return { units: null, error: `Outline hierarchy contains a cycle at ${current.stableId}.` };
      visited.add(current.stableId);
      current = byId.get(current.parentId);
    }
  }

  return {
    units: [...byId.values()].sort((left, right) => left.order - right.order || left.stableId.localeCompare(right.stableId)),
    error: null,
  };
}
