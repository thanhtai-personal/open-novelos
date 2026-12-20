-- Migration 147: metadata-only workspace browsing hot paths.
-- These indexes complement (not replace) 124 keyset and 126/142 trigram indexes.
-- Active chapters require deterministic chapter ordinal + sync_id order,
-- including nullable ordinals. The previous 124 index uses id and excludes nulls.
-- Existing unique (project_id,sync_id) constraints continue to protect ownership.
-- REVIEW on a staging database before executing on production: plain CREATE INDEX
-- takes brief write-blocking locks; the db:migrate runner wraps SQL in a transaction.
create index if not exists idx_story_documents_browse_chapter_asc
  on public.story_documents
    (project_id, timeline_chapter_number asc nulls last, sync_id asc)
  where sync_deleted_at is null and document_type = 'CHAPTER';

create index if not exists idx_story_documents_browse_chapter_desc
  on public.story_documents
    (project_id, timeline_chapter_number desc nulls last, sync_id asc)
  where sync_deleted_at is null and document_type = 'CHAPTER';

-- Exact resolver: eq(project_id) + eq(metadata_json->>sourcePath);
-- avoid a restrictive document_type predicate: PostgREST may parameterize it.
create index if not exists idx_story_documents_browse_source_path
  on public.story_documents
    (project_id, (metadata_json ->> 'sourcePath'))
  where sync_deleted_at is null;

-- Studio metadata paging defaults to active SKILL and keysets by the version ID.
create index if not exists idx_story_skills_browse_active_id
  on public.story_skills (project_id, status, id)
  where sync_deleted_at is null;
