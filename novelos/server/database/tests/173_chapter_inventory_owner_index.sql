-- Run after migration 173 on an isolated database. All fixtures roll back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('191ec563-e4be-5221-b9be-8462ed427791', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('191ec563-e4be-5221-b9be-8462ed427791', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('fa87f33f-b1c3-573c-8b90-bd1af56173c8', 'chapter-owner-index-check',
   'Chapter owner index check', '191ec563-e4be-5221-b9be-8462ed427791');

do $check$
declare
  v_project uuid := 'fa87f33f-b1c3-573c-8b90-bd1af56173c8';
  v_author uuid := '191ec563-e4be-5221-b9be-8462ed427791';
  v_batch jsonb;
  v_import jsonb;
  v_current jsonb;
  v_imported jsonb;
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_count integer;
begin
  select jsonb_agg(jsonb_build_object(
    'sourceId', 'owner-index-' || n::text,
    'chapterNumber', n,
    'title', 'Chapter ' || n::text,
    'contentMd', 'Imported chapter ' || n::text || '.'
  )) into v_batch from generate_series(1, 3) n;

  v_import := public.import_story_chapters_from_author(v_project, v_author, v_batch);
  if (v_import->>'importedCount')::integer <> 3 then
    raise exception 'Expected three imported chapter owners: %', v_import;
  end if;

  -- Remove legacy pointers from chapter 2 and give it a RAW-only version.
  select * into v_document from public.story_documents
    where project_id = v_project and metadata_json->>'importSourceId' = 'owner-index-2';
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md,
    knowledge_version, created_by_type, created_by_id, change_summary
  ) values (
    v_document.id, 4, 'RAW', 'RAW', 'Latest raw chapter 2',
    (select active_knowledge_version from public.projects where id = v_project),
    'IMPORT', v_author::text, 'RAW-only index fixture'
  ) returning * into v_raw;
  update public.story_documents set
    current_author_view_version_id = null,
    current_public_version_id = null,
    current_raw_version_id = v_raw.id,
    current_edit_version_id = null,
    current_active_version_id = null,
    current_approved_version_id = null
  where id = v_document.id;

  -- The current chapter list is an owner index: legacy p_status is ignored,
  -- and each row is a CHAPTER owner, not a selected version.
  v_current := public.novelos_mcp_page_current_chapters(
    v_project, array[1], 'RAW', 1, 20, false);
  if (v_current->>'total')::integer <> 3 then
    raise exception 'Current chapter index must include every mapped/imported owner regardless of version status: %', v_current;
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_current->'rows') item
    where item ? 'version_number' or item ? 'version_kind' or item ? 'status'
  ) then
    raise exception 'Current chapter index leaked version metadata: %', v_current;
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_current->'rows') item
    where item->>'id' = v_document.id::text
      and item->>'chapter_number' = '2'
  ) then
    raise exception 'RAW-only owner missing from chapter index: %', v_current;
  end if;

  v_imported := public.novelos_mcp_page_imported_chapters(
    v_project, 'DRAFT', 1, 20, false);
  if (v_imported->>'total')::integer <> 3 then
    raise exception 'Imported chapter index must ignore version status: %', v_imported;
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_imported->'rows') item
    where item ? 'version_number' or item ? 'version_kind' or item ? 'status'
  ) then
    raise exception 'Imported chapter index leaked version metadata: %', v_imported;
  end if;

  raise notice 'PASS: chapter list returns CHAPTER owners only; status/version selection is left to the owner read';
end $check$;
rollback;
