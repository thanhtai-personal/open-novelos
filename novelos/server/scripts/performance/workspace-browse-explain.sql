-- Read-only PostgreSQL performance diagnostics for NovelOS workspace browsing.
-- Run: psql "$DATABASE_URL" -v project_id="<project UUID>" -X -v ON_ERROR_STOP=1
--      -f novelos/server/scripts/performance/workspace-browse-explain.sql
-- Never paste credentials or EXPLAIN data that contain story prose in reports.
\if :{?project_id}
\else
  \echo 'Missing -v project_id=<UUID>'
  \quit 2
\endif

begin read only;
set local statement_timeout = '12s';

-- Collect table/index metadata before and after migration 147.
select relname, n_live_tup, seq_scan, idx_scan
from pg_stat_user_tables
where schemaname = 'public'
  and relname in ('story_documents','story_document_versions','story_entities',
    'story_entity_versions','story_ideas','story_motifs','story_skills')
order by relname;

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('story_documents','story_entities','story_ideas','story_motifs','story_skills')
  and (
    indexname like '%browse%'
    or indexname like '%project_sync%'
    or indexname like '%timeline_keyset%'
    or indexname like '%mcp%'
  )
order by tablename, indexname;

-- Largest hot path: 10-item chapter list. Include null ordinals.
explain (analyze, buffers, settings, format json)
select sync_id, sync_revision, title, document_type, timeline_chapter_number,
  current_active_version_id, current_raw_version_id
from public.story_documents
where project_id = :'project_id'::uuid
  and document_type = 'CHAPTER'
  and sync_deleted_at is null
order by timeline_chapter_number asc nulls last, sync_id asc
limit 11;

explain (analyze, buffers, settings, format json)
select sync_id, sync_revision, title, document_type, timeline_chapter_number
from public.story_documents
where project_id = :'project_id'::uuid
  and document_type = 'CHAPTER'
  and sync_deleted_at is null
order by timeline_chapter_number desc nulls last, sync_id asc
limit 11;

-- Exact sourceRef resolver; no manuscript body selected.
explain (analyze, buffers, settings, format json)
select id, sync_id, title
from public.story_documents
where project_id = :'project_id'::uuid
  and sync_deleted_at is null
  and (metadata_json ->> 'sourcePath') = 'canon/world.md'
  and document_type not like 'NOVEL_OS_DATA:%'
limit 2;

explain (analyze, buffers, settings, format json)
select id, sync_id, name, category, status, version, source_ref
from public.story_skills
where project_id = :'project_id'::uuid
  and sync_deleted_at is null
  and status = 'ACTIVE'
order by id asc
limit 11;

-- Match the count-only Studio dashboard instead of reading bodies.
explain (analyze, buffers, settings, format json)
select count(*) from public.story_documents
where project_id = :'project_id'::uuid
  and sync_deleted_at is null
  and document_type not like 'NOVEL_OS_DATA:%';

rollback;
