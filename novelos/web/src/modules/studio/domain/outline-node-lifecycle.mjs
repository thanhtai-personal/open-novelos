const RETIRED_STATUSES = new Set([
  "ARCHIVED",
  "DELETED",
  "DEPRECATED",
  "OBSOLETE",
  "REJECTED",
  "RETIRED",
  "SOFT_DELETED",
  "STALE",
  "SUPERSEDED",
  "SYNC_DELETED",
]);

const LIFECYCLE_FIELDS = [
  "status",
  "workflowStatus",
  "artifactStatus",
  "sourceLifecycle",
  "lifecycleStatus",
];

export function isRetiredOutlineNode(node) {
  if (node?.kind !== "outline") return false;
  const data = node.data && typeof node.data === "object" && !Array.isArray(node.data)
    ? node.data
    : {};
  if (["archived", "deleted", "deprecated", "obsolete", "rejected", "retired", "stale", "superseded"]
    .some((field) => data[field] === true)) return true;

  return LIFECYCLE_FIELDS.some((field) => {
    const value = field === "status" ? node.status : data[field];
    if (typeof value !== "string") return false;
    const tokens = value.toUpperCase().split(/[^A-Z0-9_]+/u);
    return tokens.some((token) => RETIRED_STATUSES.has(token));
  });
}

export function isCurrentOutlineNode(node) {
  return node?.kind === "outline" && !isRetiredOutlineNode(node);
}

export function canSelectOutlineGraphNode(node) {
  return !isRetiredOutlineNode(node);
}
