-- Revalidate the internal hierarchy of every outline approved by delegated AI.
-- An author may edit a pending proposal after service-side validation; the AI
-- approval path must not accept broken parentId/order data from that revision.
-- Direct author approval and existing story data remain unchanged.

create or replace function public.assert_ai_outline_structure(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_units jsonb;
  v_invalid boolean;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.target_type <> 'DOCUMENT'
    or v_review.review_type <> 'OUTLINE_PROPOSAL' then return; end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    return;
  end if;
  select * into v_version from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  v_units := v_version.content_json->'outlineUnits';
  if jsonb_typeof(v_units) is distinct from 'array' then
    raise exception 'OUTLINE_UNITS_INVALID';
  end if;
  if jsonb_array_length(v_units) not between 1 and 500 then
    raise exception 'OUTLINE_UNITS_INVALID';
  end if;

  select coalesce(bool_or(
    jsonb_typeof(unit.value) is distinct from 'object'
    or nullif(btrim(unit.value->>'stableId'), '') is null
    or char_length(coalesce(unit.value->>'stableId', '')) > 160
    or nullif(btrim(unit.value->>'type'), '') is null
    or char_length(coalesce(unit.value->>'type', '')) > 40
    or nullif(btrim(unit.value->>'title'), '') is null
    or char_length(coalesce(unit.value->>'title', '')) > 300
    or not case
      when jsonb_typeof(unit.value->'order') = 'number'
        and char_length(unit.value->>'order') <= 18
        and unit.value->>'order' ~ '^[0-9]+(\.0+)?$'
      then (unit.value->>'order')::numeric >= 1
      else false end
    or (unit.value ? 'parentId'
      and jsonb_typeof(unit.value->'parentId') not in ('string', 'null'))
  ), false) into v_invalid
  from jsonb_array_elements(v_units) unit(value);
  if v_invalid then raise exception 'OUTLINE_UNITS_INVALID'; end if;

  with normalized as (
    select btrim(unit.value->>'stableId') as stable_id,
      nullif(btrim(unit.value->>'parentId'), '') as parent_id,
      (unit.value->>'order')::numeric as sibling_order
    from jsonb_array_elements(v_units) unit(value)
  )
  select
    exists (select 1 from normalized group by stable_id having count(*) > 1)
    or exists (
      select 1 from normalized
      group by coalesce(parent_id, ''), sibling_order having count(*) > 1
    )
    or exists (
      select 1 from normalized child
      where child.parent_id is not null
        and not exists (select 1 from normalized parent
          where parent.stable_id = child.parent_id)
    )
    into v_invalid;
  if v_invalid then raise exception 'OUTLINE_UNITS_INVALID'; end if;

  with recursive normalized as (
    select btrim(unit.value->>'stableId') as stable_id,
      nullif(btrim(unit.value->>'parentId'), '') as parent_id
    from jsonb_array_elements(v_units) unit(value)
  ), ancestry as (
    select stable_id, parent_id, array[stable_id] as path, false as cycle
    from normalized
    union all
    select ancestry.stable_id, parent.parent_id,
      ancestry.path || parent.stable_id,
      parent.stable_id = any(ancestry.path)
    from ancestry
    join normalized parent on parent.stable_id = ancestry.parent_id
    where not ancestry.cycle
  )
  select exists(select 1 from ancestry where cycle) into v_invalid;
  if v_invalid then raise exception 'OUTLINE_UNITS_INVALID'; end if;
end;
$$;

create or replace function public.guard_ai_outline_structure()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
    or new.status <> 'APPROVED' or old.status = 'APPROVED' then
    return new;
  end if;
  perform public.assert_ai_outline_structure(new.project_id, new.id);
  return new;
end;
$$;

drop trigger if exists guard_ai_outline_structure on public.review_items;
create trigger guard_ai_outline_structure
before update of status on public.review_items
for each row execute function public.guard_ai_outline_structure();

revoke execute on function public.assert_ai_outline_structure(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.guard_ai_outline_structure()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
