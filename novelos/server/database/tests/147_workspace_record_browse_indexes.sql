-- CI regression: every workspace browse index is present and valid.
-- This file is executed only after append-only migrations on a temporary PG.
do $test$
declare
  index_name text;
begin
  foreach index_name in array array[
    'idx_story_documents_browse_chapter_asc',
    'idx_story_documents_browse_chapter_desc',
    'idx_story_documents_browse_source_path',
    'idx_story_skills_browse_active_id'
  ] loop
    if not exists (
      select 1 from pg_class index_relation
      join pg_namespace namespace on namespace.oid = index_relation.relnamespace
      join pg_index idx on idx.indexrelid = index_relation.oid
      where namespace.nspname = 'public'
        and index_relation.relname = index_name
        and idx.indisvalid and idx.indisready
    ) then
      raise exception 'WORKSPACE_BROWSE_INDEX_MISSING_OR_INVALID: %', index_name;
    end if;
  end loop;
end;
$test$;

-- Verify the keyset and exact lookup queries compile without reading prose.
explain select sync_id
from public.story_documents
where project_id = 'a91adc30-07d3-5f52-8f00-a907e6a6104b'::uuid
  and document_type = 'CHAPTER' and sync_deleted_at is null
order by timeline_chapter_number asc nulls last, sync_id asc
limit 11;

explain select sync_id
from public.story_documents
where project_id = 'a91adc30-07d3-5f52-8f00-a907e6a6104b'::uuid
  and document_type = 'CHAPTER' and sync_deleted_at is null
order by timeline_chapter_number desc nulls last, sync_id asc
limit 11;
