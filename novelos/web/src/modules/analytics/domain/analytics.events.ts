type EmptyProperties = Record<string, never>;
type Provider = 'gpt' | 'openai_api' | 'claude_api';
type TaskType =
  | 'brainstorm'
  | 'outline'
  | 'chapter_plan'
  | 'scene_plan'
  | 'write'
  | 'critique'
  | 'revise'
  | 'context_analysis'
  | 'semantic_audit'
  | 'style_audit';

export type AnalyticsEventProperties = {
  landing_viewed: EmptyProperties;
  landing_cta_clicked: { cta: string };
  sign_in_started: { method: 'google' | 'password' };
  sign_in_completed: { method: 'google' | 'password' };
  project_created: { creation_source: string };
  project_opened: { project_source: 'local' | 'cloud'; project_age_days?: number };
  project_archived: EmptyProperties;
  project_deleted: EmptyProperties;
  project_sync_started: EmptyProperties;
  project_sync_completed: { changed_file_count?: number; duration_ms: number };
  project_sync_failed: FailureProperties;
  idea_created: EmptyProperties;
  blueprint_created: EmptyProperties;
  outline_level_created: EmptyProperties;
  chapter_plan_created: ChapterProperties;
  scene_plan_created: ChapterProperties;
  scene_plan_edited: ChapterProperties;
  chapter_opened: ChapterProperties;
  chapter_draft_started: ChapterProperties & { word_count_before?: number };
  chapter_draft_saved: ChapterProperties & WordProperties & { duration_ms?: number };
  chapter_review_started: ChapterProperties;
  chapter_review_completed: ChapterProperties & { duration_ms?: number };
  chapter_ready_created: ChapterProperties;
  chapter_settled: ChapterProperties & { word_count_after?: number };
  chapter_rewrite_started: ChapterProperties & { revision_type?: string };
  chapter_rewrite_completed: ChapterProperties & { revision_type?: string; duration_ms?: number };
  timeline_opened: EmptyProperties;
  timeline_node_created: EmptyProperties;
  timeline_node_activated: EmptyProperties;
  timeline_sync_started: EmptyProperties;
  timeline_sync_completed: { affected_entity_count?: number; character_projection_count?: number; duration_ms?: number };
  timeline_sync_failed: FailureProperties;
  timeline_active_node_advanced: { from_chapter?: number; to_chapter?: number; affected_entity_count?: number; character_projection_count?: number };
  character_projection_created: ProjectionProperties;
  character_projection_updated: ProjectionProperties;
  character_projection_viewed: Pick<ProjectionProperties, 'character_id' | 'timeline_node_id'>;
  character_projection_context_used: Pick<ProjectionProperties, 'character_id' | 'timeline_node_id' | 'field_count'>;
  ai_provider_setup_started: ProviderSetupProperties;
  ai_provider_setup_completed: ProviderSetupProperties;
  ai_provider_setup_failed: ProviderSetupProperties & { failure_category?: string };
  ai_provider_enabled: ProviderSetupProperties;
  ai_provider_disabled: ProviderSetupProperties;
  ai_task_started: AiTaskProperties;
  ai_task_completed: AiTaskProperties & TokenProperties & { duration_ms: number };
  ai_task_failed: AiTaskProperties & FailureProperties;
  ai_task_cancelled: AiTaskProperties & { duration_ms?: number };
  context_prepare_started: { task_type: TaskType };
  context_prepare_completed: ContextProperties & { duration_ms: number };
  context_prepare_failed: { task_type: TaskType } & FailureProperties;
  ai_proposal_created: ProposalProperties;
  ai_proposal_approved: ProposalProperties;
  ai_proposal_edited: ProposalProperties;
  ai_proposal_rejected: ProposalProperties;
  continuity_rewind_started: RewriteProperties;
  continuity_rewind_completed: RewriteProperties & { affected_projection_count?: number; duration_ms?: number };
  downstream_state_invalidated: RewriteProperties & { affected_projection_count?: number };
  state_rebase_started: RewriteProperties;
  state_rebase_completed: RewriteProperties & { affected_projection_count?: number; duration_ms?: number };
};

type ChapterProperties = { chapter_number?: number };
type WordProperties = { word_count_before?: number; word_count_after?: number };
type FailureProperties = { duration_ms?: number; failure_category: string; recoverable?: boolean };
type ProviderSetupProperties = { provider: Provider; scope: 'workspace' | 'project' };
type AiTaskProperties = { provider: Provider; model?: string; task_type: TaskType; context_item_count?: number };
type TokenProperties = { input_token_count?: number; output_token_count?: number };
type ProposalProperties = { provider: Provider; task_type: TaskType; proposal_type?: string };
type ProjectionProperties = { character_id?: string; timeline_node_id?: string; projection_source?: string; field_count?: number };
type RewriteProperties = { chapter_number?: number; affected_chapter_count?: number };
type ContextProperties = {
  task_type: TaskType;
  source_count?: number;
  canon_item_count?: number;
  character_projection_count?: number;
  timeline_item_count?: number;
  recent_chapter_count?: number;
  estimated_tokens?: number;
};

export type AnalyticsEventName = keyof AnalyticsEventProperties;

export type AnalyticsTrackOptions<Name extends AnalyticsEventName> = {
  properties: AnalyticsEventProperties[Name];
  projectId?: string;
  chapterId?: string;
};
