-- Invalidate provisional workflow artifacts whenever an upstream live owner changes.
-- Approved/published prose remains historical evidence; only unsettled prose candidates become STALE.

create or replace function public.story_workflow_outline_depth(
  p_metadata jsonb,
  p_content jsonb default null
)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(
      p_content ->> 'outlineDepth',
      p_content ->> 'resolutionDepth',
      p_metadata ->> 'outlineDepth',
      p_metadata ->> 'resolutionDepth',
      p_metadata ->> 'depth',
      ''
    ) ~ '^[1-9][0-9]*$'
      then coalesce(
        p_content ->> 'outlineDepth',
        p_content ->> 'resolutionDepth',
        p_metadata ->> 'outlineDepth',
        p_metadata ->> 'resolutionDepth',
        p_metadata ->> 'depth'
      )::integer
    else 1
  end;
$$;

create or replace function public.mark_story_workflow_downstream_stale(
  p_project_id uuid,
  p_source_document_id uuid,
  p_source_kind text,
  p_source_depth integer default 1
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.story_document_versions v
  set status = 'STALE'
  from public.story_documents d
  where d.project_id = p_project_id
    and d.id = v.document_id
    and (p_source_document_id is null or d.id <> p_source_document_id)
    and d.current_active_version_id = v.id
    and v.status not in ('STALE', 'SUPERSEDED', 'REJECTED')
    and (
      (
        p_source_kind = 'OWNER'
        and (
          d.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE', 'SCENE_PLAN', 'PUBLICATION_PACKAGE')
          or d.document_type like 'CHAPTER_LIST%'
          or (d.document_type = 'CHAPTER' and v.status in ('RAW', 'DRAFT', 'PENDING_REVIEW'))
        )
      )
      or (
        p_source_kind = 'OUTLINE'
        and (
          (
            d.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
            and public.story_workflow_outline_depth(d.metadata_json, v.content_json) > greatest(p_source_depth, 1)
          )
          or d.document_type like 'CHAPTER_LIST%'
          or d.document_type in ('SCENE_PLAN', 'PUBLICATION_PACKAGE')
          or (d.document_type = 'CHAPTER' and v.status in ('RAW', 'DRAFT', 'PENDING_REVIEW'))
        )
      )
      or (
        p_source_kind = 'CHAPTER_MAP'
        and (
          d.document_type in ('SCENE_PLAN', 'PUBLICATION_PACKAGE')
          or (d.document_type = 'CHAPTER' and v.status in ('RAW', 'DRAFT', 'PENDING_REVIEW'))
        )
      )
      or (
        p_source_kind = 'PROSE'
        and d.document_type = 'PUBLICATION_PACKAGE'
      )
    );
end;
$$;

create or replace function public.invalidate_story_workflow_from_document_row(
  p_document public.story_documents
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source_type text := upper(coalesce(p_document.document_type, ''));
  v_source_kind text;
  v_content_json jsonb;
begin
  v_source_kind := case
    when v_source_type in ('CANON', 'PROMPT_RULE', 'TIMELINE', 'THREAD') then 'OWNER'
    when v_source_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then 'OUTLINE'
    when v_source_type like 'CHAPTER_LIST%' then 'CHAPTER_MAP'
    when v_source_type = 'CHAPTER' then 'PROSE'
    else null
  end;

  if v_source_kind is null then
    return;
  end if;

  if p_document.current_active_version_id is not null then
    select content_json
    into v_content_json
    from public.story_document_versions
    where id = p_document.current_active_version_id
      and document_id = p_document.id;
  end if;

  perform public.mark_story_workflow_downstream_stale(
    p_document.project_id,
    p_document.id,
    v_source_kind,
    public.story_workflow_outline_depth(p_document.metadata_json, v_content_json)
  );
end;
$$;

create or replace function public.invalidate_story_workflow_from_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.invalidate_story_workflow_from_document_row(new);
  return new;
end;
$$;

create or replace function public.invalidate_story_workflow_from_document_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document public.story_documents;
begin
  select *
  into v_document
  from public.story_documents
  where id = new.document_id
    and current_active_version_id = new.id;

  if v_document.id is not null then
    perform public.invalidate_story_workflow_from_document_row(v_document);
  end if;
  return new;
end;
$$;

create or replace function public.invalidate_story_workflow_from_entity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.mark_story_workflow_downstream_stale(new.project_id, null, 'OWNER', 1);
  return new;
end;
$$;

create or replace function public.invalidate_story_workflow_from_entity_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity public.story_entities;
begin
  select *
  into v_entity
  from public.story_entities
  where id = new.entity_id
    and active_version_id = new.id;

  if v_entity.id is not null then
    perform public.mark_story_workflow_downstream_stale(v_entity.project_id, null, 'OWNER', 1);
  end if;
  return new;
end;
$$;

drop trigger if exists story_documents_invalidate_workflow_downstream on public.story_documents;
create trigger story_documents_invalidate_workflow_downstream
after update of current_active_version_id, metadata_json on public.story_documents
for each row
when (
  old.current_active_version_id is distinct from new.current_active_version_id
  or old.metadata_json is distinct from new.metadata_json
)
execute function public.invalidate_story_workflow_from_document();

drop trigger if exists story_document_versions_invalidate_workflow_downstream on public.story_document_versions;
create trigger story_document_versions_invalidate_workflow_downstream
after update of content_md, content_json on public.story_document_versions
for each row
when (
  old.content_md is distinct from new.content_md
  or old.content_json is distinct from new.content_json
)
execute function public.invalidate_story_workflow_from_document_version();

drop trigger if exists story_entities_invalidate_workflow_downstream on public.story_entities;
create trigger story_entities_invalidate_workflow_downstream
after update of active_version_id, metadata_json on public.story_entities
for each row
when (
  old.active_version_id is distinct from new.active_version_id
  or old.metadata_json is distinct from new.metadata_json
)
execute function public.invalidate_story_workflow_from_entity();

drop trigger if exists story_entity_versions_invalidate_workflow_downstream on public.story_entity_versions;
create trigger story_entity_versions_invalidate_workflow_downstream
after update of data_json, content_md on public.story_entity_versions
for each row
when (
  old.data_json is distinct from new.data_json
  or old.content_md is distinct from new.content_md
)
execute function public.invalidate_story_workflow_from_entity_version();

revoke all on function public.story_workflow_outline_depth(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.mark_story_workflow_downstream_stale(uuid, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.invalidate_story_workflow_from_document_row(public.story_documents) from public, anon, authenticated;
revoke all on function public.invalidate_story_workflow_from_document() from public, anon, authenticated;
revoke all on function public.invalidate_story_workflow_from_document_version() from public, anon, authenticated;
revoke all on function public.invalidate_story_workflow_from_entity() from public, anon, authenticated;
revoke all on function public.invalidate_story_workflow_from_entity_version() from public, anon, authenticated;

notify pgrst, 'reload schema';
