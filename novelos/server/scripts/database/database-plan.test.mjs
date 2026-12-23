import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basename, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import {
  buildFreshDatabaseBundle,
  databaseDir,
  getFreshDatabaseFiles,
  serverRoot,
} from './database-plan.mjs';

test('migration sequence is unique and chapter owner index follows migration 172', () => {
  const names = getFreshDatabaseFiles().slice(1).map((file) => basename(file));
  const numbers = names.map((name) => Number(name.slice(0, 3)));

  assert.equal(new Set(numbers).size, numbers.length, 'migration numbers must be unique');
  assert.ok(names.includes('172_author_confirmed_timeline_freshness.sql'));
  assert.ok(names.includes('173_chapter_inventory_owner_index.sql'));
  assert.ok(names.includes('175_author_mcp_project_skill_delegation.sql'));
});

test('fresh database plan starts with baseline and includes ordered migrations', () => {
  const names = getFreshDatabaseFiles().map((file) => basename(file));

  assert.equal(names[0], 'baseline.sql');
  // Preserve the historical baseline contract without rejecting newly appended migrations.
  assert.deepEqual(names.slice(1, 131), [
    '001_add_reject_manual_payment.sql',
    '002_add_story_free_chapter_count.sql',
    '003_add_syndication_platform_progress.sql',
    '004_add_chapter_translations.sql',
    '005_story_versioning.sql',
    '006_story_resources.sql',
    '007_story_proposal_functions.sql',
    '008_story_review_functions.sql',
    '009_story_author_revision.sql',
    '010_local_cloud_workspace_sync.sql',
    '011_super_admin_project_access.sql',
    '013_public_business_integrity.sql',
    '014_gpt_open_ids_and_rpc_hardening.sql',
    '015_workspace_sync_chunk_uploads.sql',
    '016_story_resource_feedback.sql',
    '017_unified_story_graph_projection.sql',
    '018_story_decision_feedback_telemetry.sql',
    '019_security_audit_hardening.sql',
    '020_gpt_project_scoped_credentials.sql',
    '021_author_access_requests.sql',
    '022_reader_story_data_boundary.sql',
    '023_project_skill_management.sql',
    '024_ai_credits_and_author_gpt_links.sql',
    '025_ai_security_hardening.sql',
    '026_ai_security_admin_defense.sql',
    '027_registration_site_attribution.sql',
    '028_landing_music_settings.sql',
    '029_profile_images_storage.sql',
    '030_global_workspace_ideas.sql',
    '031_first_party_analytics.sql',
    '032_ai_project_credentials.sql',
    '033_workspace_owner_transfer_consent.sql',
    '034_workspace_owner_transfer_atomic_request.sql',
    '035_create_project_from_owned_workspace_idea.sql',
    '036_gpt_outline_self_approval_permission.sql',
    '037_public_story_controls.sql',
    '038_public_story_snapshot.sql',
    '039_public_story_ai_label.sql',
    '040_public_story_ai_usage_percent.sql',
    '041_rebase_author_review_revision.sql',
    '042_gpt_story_soft_delete_permission.sql',
    '043_public_chapter_controls.sql',
    '044_reload_publication_rpc_schema.sql',
    '045_backfill_approved_project_skills_global.sql',
    '046_admin_gpt_api_keys.sql',
    '047_admin_skill_versioning.sql',
    '048_story_style_library_and_idea_scopes.sql',
    '049_story_resource_taxonomy.sql',
    '050_story_resource_taxonomy_classifier.sql',
    '051_story_resource_three_level_scope.sql',
    '052_document_version_save_policy.sql',
    '053_entity_version_save_policy.sql',
    '054_story_graph_version_save_policy.sql',
    '055_global_correction_learning.sql',
    '056_cloud_document_version_activation.sql',
    '057_story_workflow_downstream_invalidation.sql',
    '058_document_version_activation_knowledge_version.sql',
    '059_author_github_sync.sql',
    '060_project_ai_supporter_learning_consent.sql',
    '061_author_notion_sync.sql',
    '062_correction_learning_captured_evidence_only.sql',
    '063_author_mcp_session_approval_permission.sql',
    '064_unified_story_working_release_versions.sql',
    '065_author_review_rebase_revision.sql',
    '066_noop_sync_revision_guard.sql',
    '067_outline_refinement_edges.sql',
    '068_supersede_replaced_outline_proposals.sql',
    '069_outline_approval_canon_coverage_guard.sql',
    '070_approved_document_edit_revision_tracking.sql',
    '071_outline_approval_canon_coverage_guard_repair.sql',
    '072_author_conversation_preference.sql',
    '073_author_mcp_reject_and_soft_delete.sql',
    '074_outline_refinement_levels_1_to_7.sql',
    '075_task_scoped_canon_read_budget.sql',
    '076_story_graph_read_constraints.sql',
    '077_ai_creative_workflow_guards.sql',
    '078_harden_ai_creative_workflow_guards.sql',
    '079_ai_outline_document_role_guard.sql',
    '080_chapter_raw_approved_branch_base.sql',
    '081_ai_chapter_map_source_guard.sql',
    '082_ai_chapter_draft_graph_reconciliation.sql',
    '083_author_chapter_branch_workspace_sync.sql',
    '084_adopt_ai_raw_chapter_for_author_sync.sql',
    '085_ai_chapter_raw_source_freshness.sql',
    '086_ai_chapter_author_working_continuation.sql',
    '087_ai_chapter_map_arc_source_role_guard.sql',
    '088_ai_chapter_knowledge_freshness.sql',
    '089_ai_author_chapter_requires_synced_draft.sql',
    '090_ai_author_working_prose_preservation.sql',
    '091_ai_delegated_chapter_lineage_guard.sql',
    '092_ai_chapter_map_owner_ambiguity_guard.sql',
    '093_ai_chapter_draft_owner_ambiguity_guard.sql',
    '094_preserve_author_working_on_chapter_approval.sql',
    '095_author_edited_ai_raw_working_lineage.sql',
    '096_ai_chapter_lineage_source_scoped_guard.sql',
    '097_ai_chapter_map_source_ancestry_guard.sql',
    '098_ai_outline_structure_approval_guard.sql',
    '099_ai_outline_refinement_completeness_guard.sql',
    '100_legacy_approved_chapter_raw_backfill.sql',
    '101_ai_approved_chapter_revision_over_author_working.sql',
    '102_delegated_ai_chapter_final_prose_guard.sql',
    '103_delegated_ai_chapter_final_prose_shape.sql',
    '104_author_mcp_activity_runs.sql',
    '105_indexed_motif_retrieval_taxonomy.sql',
    '106_l7_chapter_map_handoff.sql',
    '107_fix_l1_outline_approval_record_alias.sql',
    '108_ai_outline_graph_links.sql',
    '109_cloud_story_graph_library_projection.sql',
    '110_story_graph_current_outline_refinements.sql',
    '111_current_cloud_chapter_map_graph_reconciliation.sql',
    '112_ai_prose_review_snapshots.sql',
    '113_outline_graph_links_optional_on_approval.sql',
    '114_linked_parent_canon_coverage_approval_guard.sql',
    '115_preserve_active_outline_proposal_during_approval.sql',
    '116_active_outline_copyedit.sql',
    '117_active_outline_copyedit_intent.sql',
    '118_active_outline_copyedit_revision.sql',
    '119_active_outline_copyedit_workflow.sql',
    '120_exclude_deleted_chapter_map_nodes_from_story_graph_rebuild.sql',
    '121_reconcile_active_outline_graph_resources.sql',
    '122_story_skill_references.sql',
    '123_restore_legacy_story_evidence_tables.sql',
    '124_cloud_chapter_timeline_keyset.sql',
    '125_auto_reconcile_approved_chapter_map_graph.sql',
    '126_mcp_targeted_search_indexes.sql',
    '127_mcp_canonical_idea_inventory.sql',
    '128_mcp_canonical_motif_inventory.sql',
    '129_mcp_current_chapter_inventory.sql',
    '130_mcp_scoped_current_owner_search.sql',
    '131_chapter_working_version_selection.sql',
  ]);
  assert.ok(names.includes('142_slow_query_hot_path_indexes.sql'));
  assert.deepEqual([...names.slice(1)].sort(), names.slice(1));
});

test('project idea proposals assign unique source keys on every creation', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('163_project_idea_proposal_source_keys.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');

  assert.match(
    sql,
    /create or replace function public\.create_story_idea_proposal\s*\(/i,
  );
  assert.match(
    sql,
    /insert into story_ideas\s*\(\s*project_id,\s*source_key,/i,
  );
  assert.match(
    sql,
    /values\s*\(\s*p_project_id,\s*'idea-proposal:'\s*\|\|\s*gen_random_uuid\(\)::text,/i,
  );
  assert.match(sql, /insert into review_items[\s\S]*?'PENDING_REVIEW'/i);
});

test('measured slow-query indexes match the actual PostgREST and MCP filters', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('142_slow_query_hot_path_indexes.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /audit_logs\s*\(project_id,\s*action,\s*created_at desc\)/i);
  assert.match(sql, /audit_logs using gin\s*\(payload_json jsonb_path_ops\)/i);
  assert.match(sql, /story_documents using gin[\s\S]*metadata_json ->> 'sourcePath'/i);
  assert.match(sql, /story_entities using gin[\s\S]*metadata_json ->> 'sourcePath'/i);
  assert.match(sql, /story_ideas using gin\s*\(source_key gin_trgm_ops\)/i);
  assert.doesNotMatch(sql, /\b(drop|truncate|delete)\s+(table|from)\b/i);
});

test('author MCP activity is owner-scoped and server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('104_author_mcp_activity_runs.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.author_mcp_activity_runs/i);
  assert.match(sql, /where id = new\.project_id[\s\S]*owner_user_id = new\.author_user_id/i);
  assert.match(sql, /where status = 'RUNNING'/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table public\.author_mcp_activity_runs from anon, authenticated/i);
  assert.match(sql, /grant select, insert, update[\s\S]*to service_role/i);
});

test('author GitHub sync keeps encrypted credentials and handoffs server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('059_author_github_sync.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.author_github_connections/i);
  assert.match(sql, /access_token_ciphertext text not null/i);
  assert.match(sql, /create table if not exists public\.github_project_bindings/i);
  assert.match(sql, /create table if not exists public\.github_sync_handoffs/i);
  assert.match(
    sql,
    /create unique index if not exists idx_author_github_oauth_states_user/i,
  );
  assert.match(sql, /alter table public\.author_github_connections enable row level security/i);
  assert.match(sql, /revoke all on table public\.author_github_connections from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert, update, delete on table public\.github_sync_handoffs to service_role/i);
});

test('global correction learning is private and version-management independent', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('055_global_correction_learning.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table(?: if not exists)? public\.story_correction_experiences/i);
  assert.match(sql, /unique \(project_id, request_id\)/i);
  assert.match(sql, /create table(?: if not exists)? public\.skill_synthesis_proposals/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /create or replace function public\.create_skill_synthesis_run/i);
  assert.match(sql, /insert into public\.skill_synthesis_runs[\s\S]*insert into public\.skill_synthesis_run_experiences/i);
  assert.match(sql, /grant execute on function public\.create_skill_synthesis_run[\s\S]*to service_role/i);
  assert.doesNotMatch(sql, /story_document_versions|story_entity_versions|story_graph_snapshots/i);
});

test('correction synthesis only accepts successfully captured evidence', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('062_correction_learning_captured_evidence_only.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create or replace function public\.create_skill_synthesis_run/i);
  assert.match(sql, /experience_row\.capture_status\s*<>\s*'CAPTURED'/i);
  assert.match(sql, /SYNTHESIS_EVIDENCE_NOT_CAPTURED/i);
  assert.match(sql, /grant execute on function public\.create_skill_synthesis_run[\s\S]*to service_role/i);
});

test('per-owner versioning makes entity and Story Graph upgrades explicit', () => {
  const entityPolicy = getFreshDatabaseFiles().find((file) =>
    file.endsWith('053_entity_version_save_policy.sql'),
  );
  const graphPolicy = getFreshDatabaseFiles().find((file) =>
    file.endsWith('054_story_graph_version_save_policy.sql'),
  );
  assert.ok(entityPolicy);
  assert.ok(graphPolicy);
  const sql = readFileSync(entityPolicy, 'utf8');
  assert.match(sql, /create or replace function public\.sync_story_entity_from_author/i);
  assert.match(sql, /Manual Local\/Cloud workspace save/i);
  assert.match(sql, /create_story_entity_version_from_author/i);
  assert.match(sql, /Explicit entity version upgrade/i);
  const graphSql = readFileSync(graphPolicy, 'utf8');
  assert.match(graphSql, /add column if not exists version_number integer/i);
  assert.match(graphSql, /idx_story_graph_snapshots_project_version/i);

  const activationPolicy = getFreshDatabaseFiles().find((file) =>
    file.endsWith('058_document_version_activation_knowledge_version.sql'),
  );
  assert.ok(activationPolicy);
  const activationSql = readFileSync(activationPolicy, 'utf8');
  assert.match(
    activationSql,
    /issue_story_knowledge_version\(\s*p_project_id,\s*'document-version-activation'/i,
  );
  assert.match(activationSql, /'knowledgeVersion', v_knowledge/i);
});

test('style library is first-class, scope-routed, and server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('048_story_style_library_and_idea_scopes.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.story_styles/i);
  assert.match(sql, /resource_kind in \('STYLE_PROFILE', 'SCENE_DESCRIPTION'\)/i);
  assert.match(sql, /creative_scope in \('GENERAL', 'WORLD_INITIAL', 'MOTIF', 'SCENE'\)/i);
  assert.match(sql, /alter table public\.story_styles enable row level security/i);
  assert.match(sql, /revoke all on table public\.story_styles from public, anon, authenticated/i);
  assert.match(sql, /resource_type in \('SKILL', 'IDEA', 'MOTIF', 'STYLE'\)/i);
  assert.match(sql, /not in \(''SKILL'', ''IDEA'', ''MOTIF'', ''STYLE''\)/i);
});

test('workspace idea promotion is owner-scoped, active-author-only, and idempotent', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('035_create_project_from_owned_workspace_idea.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create or replace function public\.create_project_from_workspace_idea/i);
  assert.match(sql, /security invoker/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /status = 'active'[\s\S]*role in \('editor', 'admin'\)/i);
  assert.match(sql, /created_by_user_id = p_owner_user_id[\s\S]*is_archived = false/i);
  assert.match(sql, /for update/i);
  assert.match(sql, /created_project_ref is not null/i);
  assert.match(sql, /insert into public\.projects[\s\S]*insert into public\.story_ideas[\s\S]*update public\.global_workspace_ideas/i);
  assert.match(sql, /revoke execute on function public\.create_project_from_workspace_idea/i);
  assert.match(sql, /grant execute on function public\.create_project_from_workspace_idea[\s\S]*to service_role/i);
});

test('owner transfer request is atomic and restricted to an active admin', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('034_workspace_owner_transfer_atomic_request.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create or replace function public\.request_workspace_owner_transfer/i);
  assert.match(sql, /role = 'admin'/i);
  assert.match(sql, /from public\.projects[\s\S]*for update/i);
  assert.match(sql, /current_project_owner <> p_current_owner_user_id/i);
  assert.match(sql, /revoke execute on function public\.request_workspace_owner_transfer/i);
  assert.match(sql, /grant execute on function public\.request_workspace_owner_transfer[\s\S]*to service_role/i);
});

test('Cloud AI credentials are encrypted server-side and inaccessible to client roles', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('032_ai_project_credentials.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.ai_project_credentials/i);
  assert.match(sql, /ciphertext text not null/i);
  assert.match(sql, /nonce text not null/i);
  assert.match(sql, /auth_tag text not null/i);
  assert.match(sql, /key_version integer not null/i);
  assert.match(sql, /primary key \(project_id, provider\)/i);
  assert.match(sql, /alter table public\.ai_project_credentials enable row level security/i);
  assert.match(sql, /revoke all on table public\.ai_project_credentials from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert, update, delete on table public\.ai_project_credentials to service_role/i);
});

test('first-party analytics events are append-only and server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('031_first_party_analytics.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.analytics_events/i);
  assert.match(sql, /alter table public\.analytics_events enable row level security/i);
  assert.match(
    sql,
    /revoke all on table public\.analytics_events from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /grant select, insert on table public\.analytics_events to service_role/i,
  );
  assert.doesNotMatch(
    sql,
    /grant\s+(?:select|insert|update|delete)[\s\S]*analytics_events[\s\S]*to\s+(?:anon|authenticated)/i,
  );
});

test('global workspace ideas are part of fresh databases and server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('030_global_workspace_ideas.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /create table if not exists public\.global_workspace_ideas/i);
  assert.match(sql, /alter table public\.global_workspace_ideas enable row level security/i);
  assert.match(sql, /revoke all on table public\.global_workspace_ideas from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert, update, delete on table public\.global_workspace_ideas to service_role/i);
});

test('profile image storage is public-read, size-limited, and image-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('029_profile_images_storage.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /'profile-images'/i);
  assert.match(sql, /public[\s\S]*true/i);
  assert.match(sql, /2097152/i);
  assert.match(sql, /image\/png[\s\S]*image\/jpeg[\s\S]*image\/webp/i);
});

test('registration site attribution is constrained and preserved by the auth trigger', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('027_registration_site_attribution.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /registration_site text not null default 'unknown'/i);
  assert.match(
    sql,
    /check \(registration_site in \('novelos', 'demo_story', 'unknown'\)\)/i,
  );
  assert.match(sql, /raw_user_meta_data[\s\S]*registration_site/i);
  assert.match(sql, /handle_new_auth_user/i);
});

test('AI security hardening rejects request replay, records admin rejection audit, and revokes direct access', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('025_ai_security_hardening.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /AI_REQUEST_ID_REPLAY/i);
  assert.match(sql, /AI_REQUEST_ID_CONFLICT/i);
  assert.match(sql, /p_daily_credit_limit bigint/i);
  assert.match(sql, /AI_DAILY_CREDIT_LIMIT_EXCEEDED/i);
  assert.match(sql, /ai_security_audit_log/i);
  assert.match(
    sql,
    /reject_ai_credit_payment[\s\S]*insert into public\.ai_security_audit_log/i,
  );
  assert.match(
    sql,
    /revoke all on table public\.ai_security_audit_log from public, anon, authenticated/i,
  );
  assert.match(sql, /revoke all on function public\.reject_ai_credit_payment/i);
});

test('AI payment confirmation enforces admin authorization inside the security definer RPC', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('026_ai_security_admin_defense.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /confirm_ai_credit_payment/i);
  assert.match(sql, /AI_ADMIN_REQUIRED/i);
  assert.match(sql, /role = 'admin'/i);
  assert.match(
    sql,
    /confirm_ai_credit_payment[\s\S]*insert into public\.ai_security_audit_log/i,
  );
  assert.match(
    sql,
    /revoke all on function public\.confirm_ai_credit_payment/i,
  );
});

test('project skill management is opt-in, scoped, versioned, and server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('023_project_skill_management.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /allow_project_skill_write boolean not null default false/i,
  );
  assert.match(sql, /created_by_type <> 'GPT'[\s\S]*project_id is not null/i);
  assert.match(
    sql,
    /create or replace function public\.create_project_skill_version/i,
  );
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /set status = 'DEPRECATED'[\s\S]*set status = 'ACTIVE'/i);
  assert.match(sql, /if p_project_id is null then[\s\S]*SKILL_SCOPE_DENIED/i);
  assert.match(
    sql,
    /revoke execute on function public\.create_project_skill_version\([\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /create or replace function public\.sync_project_skill_from_author/i,
  );
  assert.match(
    sql,
    /p_source_ref <> \('skills\/' \|\| p_slug \|\| '\/SKILL\.md'\)/i,
  );
});

test('author MCP project skills separate OAuth owner authority from GPT credential opt-in', () => {
  const migration = join(
    databaseDir,
    'migrations',
    '175_author_mcp_project_skill_delegation.sql',
  );
  assert.ok(existsSync(migration), 'owner delegation must ship as an append-only migration');
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /if p_credential_id is null then/i);
  assert.match(sql, /owner_user_id = p_user_id/i);
  assert.match(sql, /v_creator_type := 'USER'/i);
  assert.match(sql, /allow_project_skill_write = true/i);
  assert.match(sql, /v_creator_type := 'GPT'/i);
  assert.match(sql, /revoke execute on function public\.create_project_skill_version\([\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.create_project_skill_version\([\s\S]*to service_role/i);
});

test('reader story data is available only through publication-safe application APIs', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('022_reader_story_data_boundary.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /revoke all on table[\s\S]*public\.stories,[\s\S]*public\.chapters,[\s\S]*public\.chapter_versions,[\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /public\.story_documents,[\s\S]*public\.story_graph_nodes,[\s\S]*public\.author_access_requests/i,
  );
  assert.match(
    sql,
    /drop policy if exists stories_public_read on public\.stories/i,
  );
});

test('author access requests are server-only and allow one pending request per user', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('021_author_access_requests.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /create table if not exists public\.author_access_requests/i,
  );
  assert.match(sql, /status in \('PENDING','APPROVED','REJECTED'\)/i);
  assert.match(
    sql,
    /create unique index[\s\S]*on public\.author_access_requests\(user_id\)[\s\S]*where status = 'PENDING'/i,
  );
  assert.match(
    sql,
    /alter table public\.author_access_requests enable row level security/i,
  );
  assert.match(
    sql,
    /revoke all on table public\.author_access_requests from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /create or replace function public\.review_author_access_request/i,
  );
  assert.match(
    sql,
    /revoke execute on function public\.review_author_access_request\(uuid, uuid, text, text\)[\s\S]*from public, anon, authenticated/i,
  );
});

test('GPT credentials are scoped to one project and legacy unscoped credentials are revoked', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('020_gpt_project_scoped_credentials.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /add column if not exists project_id uuid references public\.projects\(id\) on delete cascade/i,
  );
  assert.match(
    sql,
    /update public\.gpt_access_credentials[\s\S]*set revoked_at = coalesce\(revoked_at, now\(\)\)[\s\S]*where project_id is null/i,
  );
  assert.match(
    sql,
    /check \(project_id is not null or revoked_at is not null\)/i,
  );
  assert.match(
    sql,
    /on public\.gpt_access_credentials\(user_id, project_id, created_at desc\)/i,
  );
});

test('security hardening keeps syndication progress server-only and blocks unpaid plans', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('019_security_audit_hardening.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /alter table public\.syndication_platform_progress enable row level security/i,
  );
  assert.match(
    sql,
    /revoke all on table public\.syndication_platform_progress\s+from public, anon, authenticated/i,
  );
  assert.match(
    sql,
    /grant select, insert, update, delete\s+on table public\.syndication_platform_progress to service_role/i,
  );
  assert.match(
    sql,
    /if plan_row\.price_vnd > 0 then\s+raise exception 'VERIFIED_PAYMENT_REQUIRED'/i,
  );
  assert.match(
    sql,
    /revoke execute on function public\.create_subscription_for_user\(uuid, uuid\)\s+from public, anon, authenticated/i,
  );
});

test('decision feedback telemetry keeps artifact outcome separate from resource attribution', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('018_story_decision_feedback_telemetry.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /create table if not exists public\.story_artifact_decisions/i,
  );
  assert.match(
    sql,
    /create table if not exists public\.story_resource_feedback/i,
  );
  assert.match(
    sql,
    /create table if not exists public\.story_resource_events/i,
  );
  assert.match(sql, /create or replace view public\.story_resource_telemetry/i);
  assert.match(sql, /with \(security_invoker = true\)/i);
  assert.match(sql, /'AUTHOR_DIRECTION_CHANGE'/i);
  assert.match(sql, /'UNKNOWN'/i);
  assert.match(
    sql,
    /create or replace function public\.submit_story_review_decision/i,
  );
  assert.match(sql, /p_resource_feedback jsonb/i);
  assert.match(
    sql,
    /event_type in \([\s\S]*'RETRIEVED'[\s\S]*'NEGATIVE_FEEDBACK'/i,
  );
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on table public\.story_resource_feedback/i);
});

test('unified story graph migration persists the existing node-edge contract', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('017_unified_story_graph_projection.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /create table if not exists public\.story_graph_snapshots/i,
  );
  assert.match(sql, /create table if not exists public\.story_graph_nodes/i);
  assert.match(sql, /create table if not exists public\.story_graph_edges/i);
  assert.match(sql, /unique \(snapshot_id, node_id\)/i);
  assert.match(sql, /foreign key \(snapshot_id, from_node_id\)/i);
  assert.match(sql, /foreign key \(snapshot_id, to_node_id\)/i);
  assert.match(sql, /activate_story_graph_snapshot/i);
  assert.match(sql, /count\(\*\).*expected_node_count/is);
  assert.match(sql, /count\(\*\).*expected_edge_count/is);
  assert.match(
    sql,
    /alter table public\.story_graph_nodes enable row level security/i,
  );
  assert.match(
    sql,
    /alter table public\.story_graph_edges enable row level security/i,
  );
});

test('story resource feedback migration preserves graph metadata and review outcomes', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('016_story_resource_feedback.sql'),
  );
  assert.ok(migration);
  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /add column if not exists repetition_family text/i);
  assert.match(sql, /add column if not exists review_outcome text/i);
  assert.match(sql, /check \(review_outcome in \('APPROVED','REJECTED'\)\)/i);
  assert.match(sql, /after update of status on public\.review_items/i);
  assert.match(
    sql,
    /alter table public\.story_resource_usage enable row level security/i,
  );
  assert.match(
    sql,
    /revoke execute on function public\.track_story_resource_review_outcome\(\)\s+from public, anon, authenticated/i,
  );
});

test('workspace sync chunk migration keeps staging data server-only', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('015_workspace_sync_chunk_uploads.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /create table if not exists public\.workspace_sync_upload_chunks/i,
  );
  assert.match(
    sql,
    /revoke all on table public\.workspace_sync_upload_chunks from public, anon, authenticated/i,
  );
  assert.match(sql, /on delete cascade/i);
});

test('fresh database bundle preserves execution order', () => {
  const bundle = buildFreshDatabaseBundle();
  const baselineIndex = bundle.indexOf('database/baseline.sql');
  const firstMigrationIndex = bundle.indexOf(
    'database/migrations/001_add_reject_manual_payment.sql',
  );
  const storyMigrationIndex = bundle.indexOf(
    'database/migrations/005_story_versioning.sql',
  );

  assert.ok(baselineIndex >= 0);
  assert.ok(firstMigrationIndex > baselineIndex);
  assert.ok(storyMigrationIndex > firstMigrationIndex);
});

test('fresh database bundle includes promoted runtime fixes but excludes manual legacy reset', () => {
  const bundle = buildFreshDatabaseBundle();
  assert.match(bundle, /create table if not exists public\.author_mcp_skill_reads/i);
  assert.match(bundle, /add column if not exists reference_files_json/i);
  assert.match(bundle, /revoke execute on function public\.is_outline_style_only_change\(text, jsonb, jsonb\)/i);
  assert.match(bundle, /revoke execute on function public\.is_active_outline_style_review\(uuid, uuid, text, jsonb\)/i);
  assert.doesNotMatch(bundle, /RESET_LEGACY_VERSION_DATA/);
});

test('GPT Open ID migration enforces expiry and hardens story SECURITY DEFINER RPCs', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('014_gpt_open_ids_and_rpc_hardening.sql'),
  );
  assert.ok(migration);

  const sql = readFileSync(migration, 'utf8');
  assert.match(
    sql,
    /create table if not exists public\.gpt_access_credentials/i,
  );
  assert.match(sql, /interval '7 days'/i);
  assert.match(sql, /interval '90 days'/i);

  const protectedFunctions = [
    'reject_manual_payment',
    'create_story_document_proposal',
    'create_story_entity_proposal',
    'create_story_idea_proposal',
    'issue_story_knowledge_version',
    'approve_story_review',
    'reject_story_review',
    'create_author_review_revision',
  ];

  for (const functionName of protectedFunctions) {
    assert.ok(
      sql.includes(`revoke execute on function public.${functionName}(`),
      `missing execute revoke for ${functionName}`,
    );
  }
});

test('Author MCP recoverable trash supports motifs across DTO, data access, and migration', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('164_author_mcp_soft_delete_motifs.sql'),
  );
  assert.ok(migration, 'motif soft-delete migration must be part of fresh database builds');

  const sql = readFileSync(migration, 'utf8');
  assert.match(sql, /when 'MOTIF' then 'story_motifs'/i);
  assert.match(sql, /permission_row\.permission = 'story\.soft_delete'/i);
  assert.match(sql, /sync_deleted_at = \$1/i);
  assert.match(sql, /story\.record\.soft_delete/i);
  assert.match(sql, /grant execute on function public\.soft_delete_story_record_with_mcp_session[\s\S]*?to service_role/i);

  const dto = readFileSync(
    join(serverRoot, 'src/modules/story-workflow/dto/soft-delete-story-record.dto.ts'),
    'utf8',
  );
  assert.match(dto, /'MOTIF'/);

  const dataAccess = readFileSync(
    join(serverRoot, 'src/modules/story-workflow/infrastructure/data-access/story-trash.data-access.ts'),
    'utf8',
  );
  assert.match(dataAccess, /MOTIF:\s*'story_motifs'/);
});

test('AI chapter RAW save syncs the owner title on rename (migration 189)', () => {
  const migration = getFreshDatabaseFiles().find((file) =>
    file.endsWith('189_ai_chapter_raw_title_sync.sql'),
  );
  assert.ok(migration, 'title-sync migration must be part of fresh database builds');

  const sql = readFileSync(migration, 'utf8');
  // The owner UPDATE in save_ai_chapter_raw must write the new title, not
  // only move the RAW / editor-Active pointers.
  assert.match(sql, /title = p_title,/);
  assert.match(sql, /updated_at = now\(\),/);
  assert.match(sql, /CHAPTER_RAW_TITLE_PATCH_ANCHOR_MISSING/);
  assert.match(
    sql,
    /revoke execute on function public\.save_ai_chapter_raw\([\s\S]*?from public, anon, authenticated/,
  );
  assert.doesNotMatch(sql, /update public\.story_graph_nodes/);

  const regression = readFileSync(
    join(databaseDir, 'tests/189_ai_chapter_raw_title_sync.sql'),
    'utf8',
  );
  assert.match(regression, /Owner title was not synced on second save/);
  assert.match(regression, /novelos_mcp_page_current_chapters/);
  assert.match(regression, /Chapter list did not return the new title/);
});
