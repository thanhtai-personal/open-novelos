-- Project motifs are optional craft resources, not canon proposals.
-- Keep the existing proposal RPC for authors who explicitly request review.
create or replace function public.create_project_motif(
  p_project_id uuid,
  p_source_key text,
  p_source_ref text,
  p_name text,
  p_summary text,
  p_description_md text,
  p_category text,
  p_tags text[],
  p_applicable_contexts text[],
  p_avoid_contexts text[]
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.story_motifs%rowtype;
  v_motif public.story_motifs%rowtype;
begin
  if p_project_id is null
    or nullif(pg_catalog.btrim(p_name), '') is null
    or nullif(pg_catalog.btrim(p_source_key), '') is null
    or nullif(pg_catalog.btrim(p_source_ref), '') is null then
    raise exception 'INVALID_PROJECT_MOTIF';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_project_id::text || ':' || pg_catalog.lower(pg_catalog.btrim(p_name)), 0)
  );
  select * into v_existing
  from public.story_motifs
  where project_id = p_project_id
    and sync_deleted_at is null
    and (
      source_key = pg_catalog.btrim(p_source_key)
      or pg_catalog.lower(name) = pg_catalog.lower(pg_catalog.btrim(p_name))
    )
  order by updated_at desc
  limit 1
  for update;

  if found and v_existing.status <> 'DRAFT' then
    raise exception 'MOTIF_REUSE_REQUIRED:%', v_existing.id;
  end if;

  if v_existing.id is not null then
    update public.story_motifs set
      source_key = pg_catalog.btrim(p_source_key),
      source_ref = pg_catalog.btrim(p_source_ref),
      name = pg_catalog.btrim(p_name),
      summary = coalesce(p_summary, ''),
      description_md = coalesce(p_description_md, ''),
      category = coalesce(nullif(pg_catalog.btrim(p_category), ''), 'GENERAL'),
      tags = coalesce(p_tags, '{}'::text[]),
      applicable_contexts = coalesce(p_applicable_contexts, '{}'::text[]),
      avoid_contexts = coalesce(p_avoid_contexts, '{}'::text[]),
      status = 'ACTIVE'
    where id = v_existing.id
    returning * into v_motif;

    update public.review_items
    set status = 'STALE'
    where project_id = p_project_id
      and target_type = 'MOTIF'
      and target_id = v_motif.id
      and status = 'PENDING_REVIEW';
  else
    insert into public.story_motifs (
      project_id, source_key, source_ref, name, summary, description_md,
      category, status, tags, applicable_contexts, avoid_contexts
    ) values (
      p_project_id, pg_catalog.btrim(p_source_key), pg_catalog.btrim(p_source_ref),
      pg_catalog.btrim(p_name), coalesce(p_summary, ''), coalesce(p_description_md, ''),
      coalesce(nullif(pg_catalog.btrim(p_category), ''), 'GENERAL'), 'ACTIVE',
      coalesce(p_tags, '{}'::text[]), coalesce(p_applicable_contexts, '{}'::text[]),
      coalesce(p_avoid_contexts, '{}'::text[])
    ) returning * into v_motif;
  end if;

  return pg_catalog.jsonb_build_object(
    'motifId', v_motif.id,
    'status', v_motif.status,
    'sourceRef', v_motif.source_ref
  );
end;
$$;

revoke execute on function public.create_project_motif(
  uuid, text, text, text, text, text, text, text[], text[], text[]
) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    grant execute on function public.create_project_motif(
      uuid, text, text, text, text, text, text, text[], text[], text[]
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
