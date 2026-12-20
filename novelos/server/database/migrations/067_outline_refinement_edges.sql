-- Normalize cross-resolution outline lineage into queryable semantic edges.
-- JSON remains the authoring payload; this table is the verified graph index.
create table if not exists public.outline_refinement_edges (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  review_id uuid not null references public.review_items(id) on delete cascade,
  parent_document_id uuid not null references public.story_documents(id) on delete cascade,
  parent_version_id uuid not null references public.story_document_versions(id) on delete cascade,
  parent_stable_id text not null,
  child_document_id uuid not null references public.story_documents(id) on delete cascade,
  child_version_id uuid not null references public.story_document_versions(id) on delete cascade,
  child_stable_id text not null,
  parent_resolution_level smallint not null check (parent_resolution_level between 1 and 4),
  child_resolution_level smallint not null check (child_resolution_level between 2 and 5),
  parent_owner_revision bigint not null,
  relationship_kind text not null default 'refines_to'
    check (relationship_kind = 'refines_to'),
  status text not null check (status in (
    'PENDING_REVIEW', 'APPROVED', 'STALE', 'REJECTED', 'SUPERSEDED'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (child_resolution_level = parent_resolution_level + 1),
  check (parent_document_id <> child_document_id or parent_stable_id <> child_stable_id),
  unique (
    review_id, child_version_id, child_stable_id,
    parent_version_id, parent_stable_id
  )
);

create index if not exists idx_outline_refinement_edges_project_parent
  on public.outline_refinement_edges(project_id, parent_document_id, parent_stable_id, status);
create index if not exists idx_outline_refinement_edges_project_child
  on public.outline_refinement_edges(project_id, child_document_id, child_stable_id, status);
create index if not exists idx_outline_refinement_edges_review
  on public.outline_refinement_edges(review_id, child_version_id);

comment on table public.outline_refinement_edges is
  'Verified cross-document semantic outline lineage. Parent/child levels differ by exactly one; parentId remains same-document only.';
comment on column public.outline_refinement_edges.parent_owner_revision is
  'Owner revision observed when the edge was verified; use it to detect parent edits and revalidate/rebind dependent proposals.';

create or replace function public.capture_outline_refinement_edges(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
  v_child_document public.story_documents%rowtype;
  v_child_version public.story_document_versions%rowtype;
  v_parent_document public.story_documents%rowtype;
  v_parent_version public.story_document_versions%rowtype;
  v_unit jsonb;
  v_reference jsonb;
  v_references jsonb;
  v_child_stable_id text;
  v_parent_stable_id text;
  v_parent_document_ref text;
  v_parent_version_ref text;
  v_child_level integer;
  v_parent_level integer;
  v_parent_resolution_level integer;
  v_parent_document_count integer;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id;
  if not found or v_review.target_type <> 'DOCUMENT'
     or v_review.review_type <> 'OUTLINE_PROPOSAL'
     or v_review.target_version_id is null then
    return;
  end if;

  select * into v_child_document
  from public.story_documents
  where id = v_review.target_id and project_id = v_review.project_id;
  select * into v_child_version
  from public.story_document_versions
  where id = v_review.target_version_id
    and document_id = v_child_document.id;
  if not found or v_child_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    return;
  end if;

  v_child_level := case
    when v_child_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
      then (v_child_version.content_json->>'resolutionLevel')::integer
    else null
  end;
  if v_child_level is null or v_child_level not between 2 and 5
     or jsonb_typeof(v_child_version.content_json->'outlineUnits') is distinct from 'array' then
    return;
  end if;

  for v_unit in
    select unit_row.value
    from jsonb_array_elements(v_child_version.content_json->'outlineUnits') as unit_row(value)
  loop
    v_child_stable_id := nullif(btrim(v_unit->>'stableId'), '');
    if v_child_stable_id is null then continue; end if;

    if jsonb_typeof(v_unit->'refinesFrom') = 'array' then
      v_references := v_unit->'refinesFrom';
    elsif jsonb_typeof(v_unit->'refinesFrom') = 'object' then
      v_references := jsonb_build_array(v_unit->'refinesFrom');
    elsif jsonb_typeof(v_child_version.content_json->'refinesFrom') = 'array' then
      v_references := v_child_version.content_json->'refinesFrom';
    elsif jsonb_typeof(v_child_version.content_json->'refinesFrom') = 'object' then
      v_references := jsonb_build_array(v_child_version.content_json->'refinesFrom');
    else
      v_references := '[]'::jsonb;
    end if;

    for v_reference in
      select reference_row.value
      from jsonb_array_elements(v_references) as reference_row(value)
    loop
      v_parent_stable_id := nullif(btrim(coalesce(
        v_reference->>'stableId', v_reference->>'refinesFromStableId'
      )), '');
      v_parent_document_ref := nullif(btrim(coalesce(
        v_reference->>'outlineId', v_reference->>'sourceOutlineId'
      )), '');
      v_parent_version_ref := nullif(btrim(v_reference->>'sourceVersionId'), '');
      v_parent_level := case
        when coalesce(v_reference->>'resolutionLevel', v_reference->>'level', (v_child_level - 1)::text) ~ '^[0-9]+$'
          then coalesce(v_reference->>'resolutionLevel', v_reference->>'level', (v_child_level - 1)::text)::integer
        else null
      end;
      if v_parent_stable_id is null or v_parent_document_ref is null
         or v_parent_level is distinct from v_child_level - 1 then
        continue;
      end if;

      select count(*) into v_parent_document_count
      from public.story_documents document_row
      where document_row.project_id = v_review.project_id
        and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
        and (document_row.id::text = v_parent_document_ref or document_row.slug = v_parent_document_ref)
        and document_row.sync_deleted_at is null;
      if v_parent_document_count <> 1 then continue; end if;

      select * into v_parent_document
      from public.story_documents document_row
      where document_row.project_id = v_review.project_id
        and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
        and (document_row.id::text = v_parent_document_ref or document_row.slug = v_parent_document_ref)
        and document_row.sync_deleted_at is null
      limit 1;
      if not found then continue; end if;

      if v_parent_version_ref is not null then
        select * into v_parent_version
        from public.story_document_versions version_row
        where version_row.document_id = v_parent_document.id
          and version_row.id::text = v_parent_version_ref;
      else
        select * into v_parent_version
        from public.story_document_versions version_row
        where version_row.document_id = v_parent_document.id
          and version_row.id = v_parent_document.current_active_version_id;
      end if;
      if not found then continue; end if;

      v_parent_resolution_level := case
        when v_parent_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
          then (v_parent_version.content_json->>'resolutionLevel')::integer
        else null
      end;
      if v_parent_resolution_level is distinct from v_parent_level then
        continue;
      end if;
      if not exists (
        select 1
        from jsonb_array_elements(
          case when jsonb_typeof(v_parent_version.content_json->'outlineUnits') = 'array'
            then v_parent_version.content_json->'outlineUnits'
            else '[]'::jsonb
          end
        ) as parent_unit(value)
        where parent_unit.value->>'stableId' = v_parent_stable_id
      ) then
        continue;
      end if;

      insert into public.outline_refinement_edges (
        project_id, review_id, parent_document_id, parent_version_id,
        parent_stable_id, child_document_id, child_version_id, child_stable_id,
        parent_resolution_level, child_resolution_level,
        parent_owner_revision, status
      ) values (
        v_review.project_id, v_review.id, v_parent_document.id, v_parent_version.id,
        v_parent_stable_id, v_child_document.id, v_child_version.id, v_child_stable_id,
        v_parent_level, v_child_level, v_parent_document.sync_revision,
        case v_review.status
          when 'APPROVED' then 'APPROVED'
          when 'STALE' then 'STALE'
          when 'REJECTED' then 'REJECTED'
          else 'PENDING_REVIEW'
        end
      )
      on conflict (
        review_id, child_version_id, child_stable_id,
        parent_version_id, parent_stable_id
      ) do update set
        parent_owner_revision = excluded.parent_owner_revision,
        status = excluded.status,
        updated_at = now();
    end loop;
  end loop;
end;
$$;

create or replace function public.capture_outline_refinement_edges_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.capture_outline_refinement_edges(new.id);
  return new;
end;
$$;

create or replace function public.refresh_outline_refinement_edges_after_review_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_document public.story_documents%rowtype;
  v_parent_version public.story_document_versions%rowtype;
begin
  if new.target_version_id is distinct from old.target_version_id then
    update public.outline_refinement_edges
    set status = 'SUPERSEDED', updated_at = now()
    where review_id = new.id and child_version_id = old.target_version_id;
    perform public.capture_outline_refinement_edges(new.id);
  elsif new.status is distinct from old.status then
    update public.outline_refinement_edges
    set status = case new.status
          when 'APPROVED' then 'APPROVED'
          when 'STALE' then 'STALE'
          when 'REJECTED' then 'REJECTED'
          else 'PENDING_REVIEW'
        end,
        updated_at = now()
    where review_id = new.id and child_version_id = new.target_version_id;
  end if;

  -- Rebind descendants from the reviewed proposal version to the active WORKING
  -- version after approval. Only preserve a child edge when the exact stable
  -- parent node and resolution level still exist in the activated content.
  if new.status = 'APPROVED'
     and new.target_type = 'DOCUMENT'
     and new.review_type = 'OUTLINE_PROPOSAL'
     and new.target_version_id is not null then
    select * into v_parent_document
    from public.story_documents
    where id = new.target_id and project_id = new.project_id;

    if found and v_parent_document.current_active_version_id is not null then
      select * into v_parent_version
      from public.story_document_versions
      where id = v_parent_document.current_active_version_id
        and document_id = v_parent_document.id;
    end if;

    if v_parent_version.id is not null then
      if v_parent_version.id = new.target_version_id then
        update public.outline_refinement_edges edge
        set parent_owner_revision = v_parent_document.sync_revision,
            status = case when exists (
              select 1
              from jsonb_array_elements(
                case when jsonb_typeof(v_parent_version.content_json->'outlineUnits') = 'array'
                  then v_parent_version.content_json->'outlineUnits'
                  else '[]'::jsonb
                end
              ) as parent_unit(value)
              where parent_unit.value->>'stableId' = edge.parent_stable_id
                and v_parent_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
                and (v_parent_version.content_json->>'resolutionLevel')::integer = edge.parent_resolution_level
            ) and exists (
              select 1 from public.review_items child_review
              where child_review.id = edge.review_id
                and child_review.status in ('PENDING_REVIEW', 'APPROVED')
            ) then (
              select child_review.status from public.review_items child_review
              where child_review.id = edge.review_id
            ) else 'STALE' end,
            updated_at = now()
        where edge.project_id = new.project_id
          and edge.parent_document_id = new.target_id
          and edge.parent_version_id = new.target_version_id
          and edge.status in ('PENDING_REVIEW', 'APPROVED', 'STALE');
      else
      update public.outline_refinement_edges edge
      set status = 'SUPERSEDED', updated_at = now()
      where edge.project_id = new.project_id
        and edge.parent_document_id = new.target_id
        and edge.parent_version_id = new.target_version_id
        and edge.status in ('PENDING_REVIEW', 'APPROVED', 'STALE')
        and exists (
          select 1
          from public.outline_refinement_edges duplicate_edge
          where duplicate_edge.review_id = edge.review_id
            and duplicate_edge.child_version_id = edge.child_version_id
            and duplicate_edge.child_stable_id = edge.child_stable_id
            and duplicate_edge.parent_version_id = v_parent_version.id
            and duplicate_edge.parent_stable_id = edge.parent_stable_id
        );

      update public.outline_refinement_edges edge
      set parent_version_id = v_parent_version.id,
          parent_owner_revision = v_parent_document.sync_revision,
          status = (
            select child_review.status from public.review_items child_review
            where child_review.id = edge.review_id
              and child_review.status in ('PENDING_REVIEW', 'APPROVED')
          ),
          updated_at = now()
      where edge.project_id = new.project_id
        and edge.parent_document_id = new.target_id
        and edge.parent_version_id = new.target_version_id
        and edge.status in ('PENDING_REVIEW', 'APPROVED', 'STALE')
        and exists (
          select 1 from public.review_items child_review
          where child_review.id = edge.review_id
            and child_review.status in ('PENDING_REVIEW', 'APPROVED')
        )
        and not exists (
          select 1
          from public.outline_refinement_edges duplicate_edge
          where duplicate_edge.review_id = edge.review_id
            and duplicate_edge.child_version_id = edge.child_version_id
            and duplicate_edge.child_stable_id = edge.child_stable_id
            and duplicate_edge.parent_version_id = v_parent_version.id
            and duplicate_edge.parent_stable_id = edge.parent_stable_id
        )
        and exists (
          select 1
          from jsonb_array_elements(
            case when jsonb_typeof(v_parent_version.content_json->'outlineUnits') = 'array'
              then v_parent_version.content_json->'outlineUnits'
              else '[]'::jsonb
            end
          ) as parent_unit(value)
          where parent_unit.value->>'stableId' = edge.parent_stable_id
            and v_parent_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
            and (v_parent_version.content_json->>'resolutionLevel')::integer = edge.parent_resolution_level
        );
      end if;
    end if;

    update public.outline_refinement_edges edge
    set status = 'STALE', updated_at = now()
    where edge.project_id = new.project_id
      and edge.parent_document_id = new.target_id
      and edge.parent_version_id = new.target_version_id
      and edge.status in ('PENDING_REVIEW', 'APPROVED', 'STALE');
  end if;
  return new;
end;
$$;

create or replace function public.revalidate_outline_refinement_edges_after_parent_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sync_revision is distinct from old.sync_revision
     or new.current_active_version_id is distinct from old.current_active_version_id then
    update public.outline_refinement_edges edge
    set status = 'STALE', updated_at = now()
    where edge.project_id = new.project_id
      and edge.parent_document_id = new.id
      and edge.status in ('PENDING_REVIEW', 'APPROVED')
      and (
        edge.parent_owner_revision is distinct from new.sync_revision
        or edge.parent_version_id is distinct from new.current_active_version_id
      );
  end if;
  return new;
end;
$$;

drop trigger if exists revalidate_outline_refinement_edges_after_parent_change on public.story_documents;
create trigger revalidate_outline_refinement_edges_after_parent_change
after update of sync_revision, current_active_version_id on public.story_documents
for each row execute function public.revalidate_outline_refinement_edges_after_parent_change();

drop trigger if exists capture_outline_refinement_edges_on_review_insert on public.review_items;
create trigger capture_outline_refinement_edges_on_review_insert
after insert on public.review_items
for each row execute function public.capture_outline_refinement_edges_after_insert();

drop trigger if exists refresh_outline_refinement_edges_on_review_update on public.review_items;
create trigger refresh_outline_refinement_edges_on_review_update
after update of target_version_id, status on public.review_items
for each row execute function public.refresh_outline_refinement_edges_after_review_update();

do $$
declare
  v_review public.review_items%rowtype;
begin
  for v_review in
    select review_row.*
    from public.review_items review_row
    where review_row.target_type = 'DOCUMENT'
      and review_row.review_type = 'OUTLINE_PROPOSAL'
      and review_row.target_version_id is not null
  loop
    perform public.capture_outline_refinement_edges(v_review.id);
  end loop;
end;
$$;

alter table public.outline_refinement_edges enable row level security;
revoke all on table public.outline_refinement_edges from public, anon, authenticated;
revoke execute on function public.capture_outline_refinement_edges(uuid)
  from public, anon, authenticated;
revoke execute on function public.capture_outline_refinement_edges_after_insert()
  from public, anon, authenticated;
revoke execute on function public.refresh_outline_refinement_edges_after_review_update()
  from public, anon, authenticated;
revoke execute on function public.revalidate_outline_refinement_edges_after_parent_change()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.outline_refinement_edges to service_role;
    grant execute on function public.capture_outline_refinement_edges(uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
