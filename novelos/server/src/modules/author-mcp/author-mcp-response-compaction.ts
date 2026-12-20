// Response compaction for Author MCP tools: metadata that the client already
// holds (server instructions, earlier pages) is referenced instead of resent.
// Story content, version identity and continuation offsets are never dropped.

export const AI_USE_POLICY_REF = 'novelos-ai-use-policy@1';

// Task-start tools return the full machine policy; every other response
// carries only policyRef (the same policy is in the server instructions).
const FULL_POLICY_TOOLS = new Set([
  'prepareStoryContext',
  'prepareOutlineContext',
  'prepareChapterWrite',
]);

// Opt-in graph node fields; the default node keeps identity and navigation.
const GRAPH_NODE_DETAIL_FIELDS = new Set([
  'skillProvenance',
  'provenance',
  'resourceType',
]);

// Fields a continuation page needs: same owner, same version, next offset.
const CONTINUATION_PAGE_FIELDS = [
  'id',
  'baseVersionId',
  'baseOwnerRevision',
  'contentMd',
  'contentOffset',
  'contentTotalChars',
  'nextContentOffset',
  'contentJsonPage',
  'contentJsonOffset',
  'contentJsonTotalChars',
  'nextContentJsonOffset',
  'truncated',
  'continuationHint',
  'responseBudget',
  'appliedMaxChars',
  'requestedMaxChars',
] as const;

export type CompactionContext = {
  toolName: string;
  readOnly: boolean;
  payload?: Record<string, unknown>;
  query?: Record<string, unknown>;
};

export function compactAuthorMcpResult(
  value: unknown,
  context: CompactionContext,
): unknown {
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = { ...value };

  if ('aiUsePolicy' in result && !FULL_POLICY_TOOLS.has(context.toolName)) {
    delete result.aiUsePolicy;
    result.policyRef = AI_USE_POLICY_REF;
  }

  if (result.continuationHint === null) delete result.continuationHint;
  if (isRecord(result.responseBudget) && result.responseBudget.partial !== true)
    delete result.responseBudget;
  if (
    typeof result.requestedMaxChars === 'number' &&
    result.requestedMaxChars === result.appliedMaxChars
  ) {
    delete result.requestedMaxChars;
    delete result.appliedMaxChars;
  }

  if (context.readOnly) {
    // skillOrchestration repeats skillRouting; non-empty routing stays.
    delete result.skillOrchestration;
    for (const key of ['skillRouting', 'skillRoutingWarnings']) {
      if (Array.isArray(result[key]) && !(result[key] as unknown[]).length)
        delete result[key];
    }
  }

  if (context.toolName === 'searchStoryGraph' && Array.isArray(result.items)) {
    const detail = graphDetailFields(context.payload);
    result.items = result.items.map((item) => compactGraphNode(item, detail));
  }

  return result;
}

// Later pages of one document only need what proves they belong to the same
// version; title, status, routing and receipts were returned on the first page.
export function compactContinuationPage(value: unknown): unknown {
  if (!isRecord(value)) return value;
  const page: Record<string, unknown> = {};
  for (const key of CONTINUATION_PAGE_FIELDS) {
    if (key in value) page[key] = value[key];
  }
  if ('policyRef' in value) page.policyRef = value.policyRef;
  page.continuationPage = true;
  return page;
}

function graphDetailFields(payload?: Record<string, unknown>): Set<string> {
  if (payload?.verbose === true) return new Set(GRAPH_NODE_DETAIL_FIELDS);
  const requested = Array.isArray(payload?.fields) ? payload.fields : [];
  return new Set(
    requested.filter(
      (field): field is string =>
        typeof field === 'string' && GRAPH_NODE_DETAIL_FIELDS.has(field),
    ),
  );
}

function compactGraphNode(item: unknown, detail: Set<string>): unknown {
  if (!isRecord(item)) return item;
  const node: Record<string, unknown> = { ...item };
  // Keep the unverified-provenance signal without the full provenance rows.
  if (Array.isArray(item.skillProvenance))
    node.skillProvenanceCount = item.skillProvenance.length;
  for (const field of GRAPH_NODE_DETAIL_FIELDS) {
    if (!detail.has(field)) delete node[field];
  }
  for (const [key, entry] of Object.entries(node)) {
    if (entry === null) delete node[key];
  }
  return node;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
