-- A deleted CHAPTER still reserves (project_id, document_type, slug).
-- Newly created RAW owners use "chuong-<number>-<title-slug>". If a prior
-- deleted owner reserved that canonical slug, ON CONFLICT DO NOTHING would
-- read the tombstone and raise DOCUMENT_NOT_FOUND.
--
-- Keep the tombstone and its versions intact. When the requested slug is a
-- tombstone, insert a new CHAPTER owner using a unique internal slug.
-- The existing active-owner and source-version guards still run after this.
-- Do not relax the unique constraint or reactivate the author's deleted work.
begin;

do $chapter_raw_tombstone$
declare
  v_signature pg_catalog.regprocedure :=
    pg_catalog.to_regprocedure('public.save_ai_chapter_raw(uuid,text,text,text,jsonb,uuid,bigint,text,text,jsonb)');
  v_definition text;
  v_old_guard text := $old_guard$
  if not found or v_document.sync_deleted_at is not null then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;
$old_guard$;
  v_new_guard text := $new_guard$
  if not found then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;
  if v_document.sync_deleted_at is not null then
    -- Preserve the deleted owner and its history. The generated slug only
    -- identifies a fresh Cloud owner; metadata retains the chapter number.
    -- Only for an actual canonical-slug tombstone collision, append a UUID
    -- discriminator. The INSERT is atomic with the RAW version write.
    insert into public.story_documents(
      project_id, document_type, slug, title, metadata_json
    ) values (
      p_project_id, 'CHAPTER',
      p_slug || '-raw-' || pg_catalog.replace(gen_random_uuid()::text, '-', ''),
      p_title, p_metadata_json
    ) returning * into v_document;
  end if;
$new_guard$;
begin
  if v_signature is null then
    raise exception 'CHAPTER_RAW_SAVE_FUNCTION_REQUIRED';
  end if;

  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_new_guard) > 0 then
    -- Safe to replay when the expected replacement is already deployed.
    return;
  end if;
  if pg_catalog.strpos(v_definition, v_old_guard) = 0 then
    raise exception 'CHAPTER_RAW_TOMBSTONE_PATCH_ANCHOR_MISSING';
  end if;
  v_definition := pg_catalog.replace(v_definition, v_old_guard, v_new_guard);
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef(v_signature);
  if pg_catalog.strpos(v_definition, v_new_guard) = 0
      or pg_catalog.strpos(v_definition, v_old_guard) > 0 then
    raise exception 'CHAPTER_RAW_TOMBSTONE_PATCH_FAILED';
  end if;
end;
$chapter_raw_tombstone$;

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
