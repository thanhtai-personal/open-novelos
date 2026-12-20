-- An author's chapter revision always reads explicit editor ACTIVE first,
-- otherwise the highest numeric version of any branch. Saving RAW creates
-- max(version_number) + 1 and switches editor ACTIVE to that new RAW atomically.
-- It MUST NOT rewrite or repoint the reader PUBLIC, EDIT, or legacy versions.
--
-- Apply only to the known signature from migration 144. Fail closed if the
-- deployed function differs; never replace the entire function from an old
-- migration or weaken per-project ownership/knowledge version checks.
begin;
do $chapter_raw_active$
declare
  v_signature pg_catalog.regprocedure :=
    pg_catalog.to_regprocedure('public.save_ai_chapter_raw(uuid,text,text,text,jsonb,uuid,bigint,text,text,jsonb)');
  v_definition text;
  v_old_guard text := $old_guard$
    if (v_document.current_public_version_id is not null
        and p_source_version_id is distinct from v_document.current_public_version_id)
       or (v_document.current_public_version_id is null
        and v_document.current_edit_version_id is not null
        and p_source_version_id is distinct from v_document.current_edit_version_id)
       or (v_source.version_kind = 'RAW'
        and p_source_version_id is distinct from v_document.current_raw_version_id)
       or (v_source.version_kind = 'EDIT'
        and p_source_version_id is distinct from v_document.current_edit_version_id)
       or (v_source.version_kind = 'PUBLIC'
        and p_source_version_id is distinct from v_document.current_public_version_id)
       or (v_source.version_kind = 'APPROVED'
        and p_source_version_id is distinct from v_document.current_approved_version_id)
       or (v_source.version_kind = 'WORKING'
        and p_source_version_id is distinct from v_document.current_active_version_id)
       or v_source.version_kind not in ('RAW', 'EDIT', 'PUBLIC', 'APPROVED', 'WORKING') then
      raise exception 'CHAPTER_SOURCE_VERSION_STALE';
    end if;
$old_guard$;
  v_new_guard text := $new_guard$
    if v_document.current_author_view_version_id is not null then
      -- Use the exact editor-selected Active, including an older EDIT/PUBLIC.
      if p_source_version_id is distinct from v_document.current_author_view_version_id then
        raise exception 'CHAPTER_SOURCE_VERSION_STALE';
      end if;
    elsif p_source_version_id is distinct from (
      select candidate.id
      from public.story_document_versions candidate
      where candidate.document_id = v_document.id
      order by candidate.version_number desc, candidate.id desc
      limit 1
    ) then
      -- No Active selection: the source must be the highest numeric version.
      raise exception 'CHAPTER_SOURCE_VERSION_STALE';
    end if;
$new_guard$;
  v_old_missing_source text := $old_source$
  elsif v_document.current_public_version_id is not null
     or v_document.current_edit_version_id is not null
     or v_document.current_raw_version_id is not null
     or v_document.current_approved_version_id is not null
     or v_document.current_active_version_id is not null then
$old_source$;
  v_new_missing_source text := $new_source$
  elsif exists (
    select 1 from public.story_document_versions existing_version
    where existing_version.document_id = v_document.id
  ) then
$new_source$;
  v_old_pointer text := $old_pointer$
    current_raw_version_id = v_raw.id,
    raw_revision = raw_revision + 1,
$old_pointer$;
  v_new_pointer text := $new_pointer$
    current_raw_version_id = v_raw.id,
    current_author_view_version_id = v_raw.id,
    raw_revision = raw_revision + 1,
$new_pointer$;
begin
  if v_signature is null then
    raise exception 'SAVE_AI_CHAPTER_RAW_REQUIRED';
  end if;
  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_old_guard) = 0
      or pg_catalog.strpos(v_definition, v_old_missing_source) = 0
      or pg_catalog.strpos(v_definition, v_old_pointer) = 0 then
    raise exception 'CHAPTER_RAW_GUARD_DRIFTED';
  end if;

  -- The same document/project locks, append-only version INSERT and
  -- knowledge version checks remain in place.
  v_definition := pg_catalog.replace(v_definition, v_old_guard, v_new_guard);
  v_definition := pg_catalog.replace(v_definition, v_old_missing_source, v_new_missing_source);
  v_definition := pg_catalog.replace(v_definition, v_old_pointer, v_new_pointer);
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_new_guard) = 0
      or pg_catalog.strpos(v_definition, v_new_missing_source) = 0
      or pg_catalog.strpos(v_definition, v_new_pointer) = 0
      or pg_catalog.strpos(v_definition, v_old_guard) > 0 then
    raise exception 'CHAPTER_RAW_ACTIVE_PATCH_INCOMPLETE';
  end if;
end;
$chapter_raw_active$;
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
