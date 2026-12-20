export function addOutlineUnit(units, parentId = null, createId = defaultStableId) {
  const siblingOrder = units
    .filter((unit) => (unit.parentId ?? null) === parentId)
    .reduce((maximum, unit) => Math.max(maximum, Number(unit.order) || 0), 0);
  const stableId = createId();
  return [
    ...units,
    {
      stableId,
      type: "PHASE",
      title: "",
      order: siblingOrder + 1,
      parentId,
      summary: "",
    },
  ];
}

export function updateOutlineUnit(units, stableId, patch) {
  return units.map((unit) =>
    unit.stableId === stableId ? { ...unit, ...patch, stableId: unit.stableId } : unit,
  );
}

export function addOutlineUnitReference(units, stableId) {
  return units.map((unit) => {
    if (unit.stableId !== stableId) return unit;
    const references = Array.isArray(unit.references) ? unit.references : [];
    if (references.length >= 100) return unit;
    return { ...unit, references: [...references, { type: "", id: "" }] };
  });
}

export function updateOutlineUnitReference(units, stableId, referenceIndex, patch) {
  return units.map((unit) => {
    if (unit.stableId !== stableId || !Array.isArray(unit.references)) return unit;
    return {
      ...unit,
      references: unit.references.map((reference, index) =>
        index === referenceIndex ? { ...reference, ...patch } : reference,
      ),
    };
  });
}

export function removeOutlineUnitReference(units, stableId, referenceIndex) {
  return units.map((unit) => {
    if (unit.stableId !== stableId || !Array.isArray(unit.references)) return unit;
    return { ...unit, references: unit.references.filter((_, index) => index !== referenceIndex) };
  });
}

export function removeOutlineUnit(units, stableId) {
  const deleted = units.find((unit) => unit.stableId === stableId);
  if (!deleted) return units;

  const parentId = deleted.parentId ?? null;
  const compareOrder = (left, right) =>
    Number(left.order) - Number(right.order) || left.stableId.localeCompare(right.stableId);
  const siblings = units
    .filter((unit) => unit.stableId !== stableId && (unit.parentId ?? null) === parentId)
    .sort(compareOrder);
  const promotedChildren = units
    .filter((unit) => unit.parentId === stableId)
    .sort(compareOrder)
    .map((unit) => ({ ...unit, parentId }));
  const insertAt = siblings.findIndex((unit) => compareOrder(deleted, unit) < 0);
  const nextSiblings = [...siblings];
  nextSiblings.splice(insertAt < 0 ? nextSiblings.length : insertAt, 0, ...promotedChildren);
  const orderById = new Map(nextSiblings.map((unit, index) => [unit.stableId, index + 1]));

  return units
    .filter((unit) => unit.stableId !== stableId)
    .map((unit) => {
      if (unit.parentId === stableId) {
        return { ...unit, parentId, order: orderById.get(unit.stableId) };
      }
      if ((unit.parentId ?? null) === parentId) {
        return { ...unit, order: orderById.get(unit.stableId) };
      }
      return unit;
    });
}

function defaultStableId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `outline-${crypto.randomUUID()}`;
  }
  throw new Error("STABLE_ID_GENERATOR_UNAVAILABLE");
}
