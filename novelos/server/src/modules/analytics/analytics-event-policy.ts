const EVENT_PROPERTY_ALLOWLIST = {
  landing_viewed: [],
  landing_cta_clicked: ['cta'],
  sign_in_started: ['method'],
  sign_in_completed: ['method'],
  project_created: ['creation_source'],
  project_opened: ['project_age_days', 'project_source'],
  project_archived: [],
  project_deleted: [],
  project_sync_started: [],
  project_sync_completed: ['changed_file_count', 'duration_ms'],
  project_sync_failed: ['duration_ms', 'failure_category', 'recoverable'],
  idea_created: [],
  blueprint_created: [],
  outline_level_created: [],
  chapter_plan_created: ['chapter_number'],
  scene_plan_created: ['chapter_number'],
  scene_plan_edited: ['chapter_number'],
  chapter_opened: ['chapter_number'],
  chapter_draft_started: ['chapter_number', 'word_count_before'],
  chapter_draft_saved: [
    'chapter_number',
    'word_count_before',
    'word_count_after',
    'duration_ms',
  ],
  chapter_review_started: ['chapter_number'],
  chapter_review_completed: ['chapter_number', 'duration_ms'],
  chapter_ready_created: ['chapter_number'],
  chapter_settled: ['chapter_number', 'word_count_after'],
  chapter_rewrite_started: ['chapter_number', 'revision_type'],
  chapter_rewrite_completed: ['chapter_number', 'revision_type', 'duration_ms'],
  timeline_opened: [],
  timeline_node_created: [],
  timeline_node_activated: [],
  timeline_sync_started: [],
  timeline_sync_completed: [
    'affected_entity_count',
    'character_projection_count',
    'duration_ms',
  ],
  timeline_sync_failed: ['duration_ms', 'failure_category', 'recoverable'],
  timeline_active_node_advanced: [
    'from_chapter',
    'to_chapter',
    'affected_entity_count',
    'character_projection_count',
  ],
  character_projection_created: [
    'character_id',
    'timeline_node_id',
    'projection_source',
    'field_count',
  ],
  character_projection_updated: [
    'character_id',
    'timeline_node_id',
    'projection_source',
    'field_count',
  ],
  character_projection_viewed: ['character_id', 'timeline_node_id'],
  character_projection_context_used: [
    'character_id',
    'timeline_node_id',
    'field_count',
  ],
  ai_provider_setup_started: ['provider', 'scope'],
  ai_provider_setup_completed: ['provider', 'scope'],
  ai_provider_setup_failed: ['provider', 'scope', 'failure_category'],
  ai_provider_enabled: ['provider', 'scope'],
  ai_provider_disabled: ['provider', 'scope'],
  ai_task_started: ['provider', 'model', 'task_type', 'context_item_count'],
  ai_task_completed: [
    'provider',
    'model',
    'task_type',
    'context_item_count',
    'input_token_count',
    'output_token_count',
    'duration_ms',
  ],
  ai_task_failed: [
    'provider',
    'model',
    'task_type',
    'duration_ms',
    'failure_category',
    'recoverable',
  ],
  ai_task_cancelled: ['provider', 'model', 'task_type', 'duration_ms'],
  context_prepare_started: ['task_type'],
  context_prepare_completed: [
    'task_type',
    'source_count',
    'canon_item_count',
    'character_projection_count',
    'timeline_item_count',
    'recent_chapter_count',
    'estimated_tokens',
    'duration_ms',
  ],
  context_prepare_failed: [
    'task_type',
    'duration_ms',
    'failure_category',
    'recoverable',
  ],
  ai_proposal_created: ['task_type', 'provider', 'proposal_type'],
  ai_proposal_approved: ['task_type', 'provider', 'proposal_type'],
  ai_proposal_edited: ['task_type', 'provider', 'proposal_type'],
  ai_proposal_rejected: ['task_type', 'provider', 'proposal_type'],
  continuity_rewind_started: ['chapter_number', 'affected_chapter_count'],
  continuity_rewind_completed: [
    'chapter_number',
    'affected_chapter_count',
    'affected_projection_count',
    'duration_ms',
  ],
  downstream_state_invalidated: [
    'chapter_number',
    'affected_chapter_count',
    'affected_projection_count',
  ],
  state_rebase_started: ['chapter_number', 'affected_chapter_count'],
  state_rebase_completed: [
    'chapter_number',
    'affected_chapter_count',
    'affected_projection_count',
    'duration_ms',
  ],
} as const;

const ANONYMOUS_EVENT_NAMES = new Set([
  'landing_viewed',
  'landing_cta_clicked',
  'sign_in_started',
]);
const ALLOWED_SOURCES = new Set(['web', 'api']);
const MAX_CLIENT_CLOCK_DRIFT_MS = 24 * 60 * 60 * 1000;

export type AnalyticsEventName = keyof typeof EVENT_PROPERTY_ALLOWLIST;
export type AnalyticsPropertyValue = string | number | boolean | null;

export type AnalyticsEventInput = {
  eventName: string;
  eventVersion?: number;
  anonymousId: string;
  sessionId: string;
  projectId?: string;
  chapterId?: string;
  source: string;
  route: string;
  properties?: Record<string, unknown>;
  occurredAt?: string;
};

export type AnalyticsEventInsert = {
  event_name: AnalyticsEventName;
  event_version: number;
  user_id: string | null;
  anonymous_id: string;
  session_id: string;
  project_id: string | null;
  chapter_id: string | null;
  source: string;
  route: string;
  properties: Record<string, AnalyticsPropertyValue>;
  occurred_at: string;
};

export function normalizeAnalyticsEvent(
  input: AnalyticsEventInput,
  context: { now: Date; userId: string | null },
): AnalyticsEventInsert {
  if (!Object.hasOwn(EVENT_PROPERTY_ALLOWLIST, input.eventName)) {
    throw new Error('ANALYTICS_EVENT_NOT_ALLOWED');
  }
  const eventName = input.eventName as AnalyticsEventName;
  if (!ALLOWED_SOURCES.has(input.source)) {
    throw new Error('ANALYTICS_SOURCE_INVALID');
  }

  const allowedProperties = new Set<string>(
    EVENT_PROPERTY_ALLOWLIST[eventName],
  );
  const properties: Record<string, AnalyticsPropertyValue> = {};
  for (const [key, value] of Object.entries(input.properties ?? {})) {
    if (!allowedProperties.has(key)) {
      throw new Error('ANALYTICS_PROPERTY_NOT_ALLOWED');
    }
    if (!isAnalyticsPropertyValue(value)) {
      throw new Error('ANALYTICS_PROPERTY_VALUE_INVALID');
    }
    properties[key] = typeof value === 'string' ? value.slice(0, 200) : value;
  }
  if (!context.userId && !ANONYMOUS_EVENT_NAMES.has(eventName)) {
    throw new Error('ANALYTICS_AUTH_REQUIRED');
  }

  return {
    event_name: eventName,
    event_version: input.eventVersion ?? 1,
    user_id: context.userId,
    anonymous_id: input.anonymousId,
    session_id: input.sessionId,
    project_id: cleanReference(input.projectId),
    chapter_id: cleanReference(input.chapterId),
    source: input.source,
    route: cleanRoute(input.route),
    properties,
    occurred_at: acceptedOccurredAt(input.occurredAt, context.now),
  };
}

export function isAnalyticsEventName(
  value: string,
): value is AnalyticsEventName {
  return Object.hasOwn(EVENT_PROPERTY_ALLOWLIST, value);
}

function isAnalyticsPropertyValue(
  value: unknown,
): value is AnalyticsPropertyValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function cleanReference(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized.slice(0, 160) : null;
}

function cleanRoute(value: string): string {
  const normalized = value.trim();
  if (!normalized.startsWith('/')) throw new Error('ANALYTICS_ROUTE_INVALID');
  return normalized.slice(0, 500);
}

function acceptedOccurredAt(value: string | undefined, now: Date): string {
  if (!value) return now.toISOString();
  const occurredAt = new Date(value);
  if (
    Number.isNaN(occurredAt.getTime()) ||
    Math.abs(now.getTime() - occurredAt.getTime()) > MAX_CLIENT_CLOCK_DRIFT_MS
  ) {
    return now.toISOString();
  }
  return occurredAt.toISOString();
}
