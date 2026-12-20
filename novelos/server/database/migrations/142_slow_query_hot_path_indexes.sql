-- Index the measured NovelOS hot paths without changing audit receipts,
-- current-version search semantics, RLS, or approval/continuity rules.
--
-- Measured queries:
-- 1. audit_logs: project_id + action ANY (...) + payload_json @> (...)
--    ordered by created_at DESC, LIMIT 1000.
-- 2. novelos_mcp_search_story_candidate_ids: substring search on
--    story_documents/story_entities metadata_json->>'sourcePath'.
-- 3. story_ideas search: source_key ILIKE '%token%'.
--
-- The name/slug/markdown trigram indexes already exist in migration 126.
-- Do NOT duplicate them here.
--
-- Intentionally use regular (not partial) indexes for audit_logs: PostgREST
-- parameterizes action = ANY($n), and a generic plan cannot reliably prove
-- that a parameterized predicate implies a partial index predicate.
-- jsonb_path_ops is optimized for @> containment used by read receipts.
create index if not exists idx_audit_logs_project_action_created
  on public.audit_logs (project_id, action, created_at desc);

create index if not exists idx_audit_logs_payload_containment
  on public.audit_logs using gin (payload_json jsonb_path_ops);

-- These expression indexes match the RPC's exact metadata extraction.
-- pg_trgm was installed by migration 126.
create index if not exists idx_story_documents_source_path_trgm
  on public.story_documents using gin
  ((metadata_json ->> 'sourcePath') gin_trgm_ops);

create index if not exists idx_story_entities_source_path_trgm
  on public.story_entities using gin
  ((metadata_json ->> 'sourcePath') gin_trgm_ops);

-- Other idea fields were indexed in migration 126; source_key was omitted.
create index if not exists idx_story_ideas_source_key_trgm
  on public.story_ideas using gin (source_key gin_trgm_ops);
