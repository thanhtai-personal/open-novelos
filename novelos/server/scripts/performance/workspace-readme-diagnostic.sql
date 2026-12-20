-- READ-ONLY. Run in the SQL editor of the NEW NovelOS database.
-- This is a data diagnostic, not a data cleanup or a migration.
-- A legacy import may have labeled README.md as document_type CHAPTER.
select
  project_id, id, sync_id, document_type, title, slug,
  metadata_json ->> 'sourcePath' as source_path,
  current_active_version_id, current_raw_version_id,
  sync_deleted_at
from public.story_documents
where document_type = 'CHAPTER'
  and lower(coalesce(metadata_json ->> 'sourcePath', '')) ~ '(^|/)readme[.]md$'
order by project_id, source_path, id;

-- Check whether the new database already has the hot-path indexes.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_story_documents_browse_chapter_asc',
    'idx_story_documents_browse_chapter_desc',
    'idx_story_documents_browse_source_path',
    'idx_story_skills_browse_active_id'
  )
order by indexname;

-- Baseline row counts for the record browser; zero data modifications.
select document_type, count(*) as active_records
from public.story_documents
where sync_deleted_at is null
group by document_type
order by active_records desc, document_type;
