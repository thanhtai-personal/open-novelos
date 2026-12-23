-- Renaming a chapter through an AI RAW save must rename its CHAPTER owner.
--
-- save_ai_chapter_raw (migration 144, patched by 152/160) only wrote
-- p_title when inserting a brand-new owner. The final owner UPDATE moved
-- the RAW / editor-Active pointers but never set title, so a second save
-- with a new title kept the first title forever. Chapter inventory reads
-- story_documents.title directly (migrations 173/181), so listStoryChapters
-- kept returning the stale name even though the prose was new.
--
-- Patch only the known owner UPDATE in place, following the 152/160
-- pattern: fail closed if the deployed function drifted, stay replay-safe
-- when the patch is already applied, and keep every existing guard
-- (ownership, knowledge version, source version, tombstone handling).
-- The slug is intentionally unchanged: renaming must not move the owner
-- identity that existing versions and links already reference.
--
-- Graph labels are deliberately not rewritten here. Story graph nodes are
-- immutable snapshot projections with a content_hash (migration 017), and
-- CHAPTER-#### node labels come from the chapter-map outline title, not
-- the chapter owner title (migrations 082/111). Mutating an ACTIVE
-- snapshot inside a prose save would break snapshot immutability and mix
-- the planned outline name with the owner's actual name; the graph keeps
-- its own reconciliation path.
begin;

do $chapter_raw_title$
declare
  v_signature pg_catalog.regprocedure :=
    pg_catalog.to_regprocedure('public.save_ai_chapter_raw(uuid,text,text,text,jsonb,uuid,bigint,text,text,jsonb)');
  v_definition text;
  v_old_pointer text := $old_pointer$
  update public.story_documents set
    current_raw_version_id = v_raw.id,
    current_author_view_version_id = v_raw.id,
    raw_revision = raw_revision + 1,
$old_pointer$;
  v_new_pointer text := $new_pointer$
  update public.story_documents set
    title = p_title,
    current_raw_version_id = v_raw.id,
    current_author_view_version_id = v_raw.id,
    raw_revision = raw_revision + 1,
    updated_at = now(),
$new_pointer$;
begin
  if v_signature is null then
    raise exception 'CHAPTER_RAW_SAVE_FUNCTION_REQUIRED';
  end if;

  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_new_pointer) > 0 then
    -- Safe to replay when the expected replacement is already deployed.
    return;
  end if;
  if pg_catalog.strpos(v_definition, v_old_pointer) = 0 then
    raise exception 'CHAPTER_RAW_TITLE_PATCH_ANCHOR_MISSING';
  end if;
  v_definition := pg_catalog.replace(v_definition, v_old_pointer, v_new_pointer);
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_new_pointer) = 0
      or pg_catalog.strpos(v_definition, v_old_pointer) > 0 then
    raise exception 'CHAPTER_RAW_TITLE_PATCH_FAILED';
  end if;
end;
$chapter_raw_title$;

-- Creating a replacement function must not expose the security-definer RPC
-- to client roles. Retain the explicit service-role boundary.
revoke execute on function public.save_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, jsonb
) from public, anon, authenticated;
do $grant_service_role$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    grant execute on function public.save_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, jsonb
    ) to service_role;
  end if;
end;
$grant_service_role$;

notify pgrst, 'reload schema';
commit;
