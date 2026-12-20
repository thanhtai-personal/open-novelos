-- Atomically select exactly one project-owned STYLE_PROFILE.
-- The existing Style Profile resource remains the single source of truth.
create or replace function public.select_project_story_style(
  p_project_id uuid,
  p_style_id uuid
)
returns public.story_styles
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_selected public.story_styles;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text, 0));

  select *
    into v_selected
  from public.story_styles
  where id = p_style_id
    and project_id = p_project_id
    and resource_kind = 'STYLE_PROFILE'
    and status = 'ACTIVE'
    and sync_deleted_at is null
  for update;

  if not found then
    raise exception 'PROJECT_STYLE_NOT_FOUND'
      using errcode = 'P0002';
  end if;

  update public.story_styles
  set metadata_json = jsonb_set(
    coalesce(metadata_json, '{}'::jsonb),
    '{activeForProject}',
    case when id = p_style_id then 'true'::jsonb else 'false'::jsonb end,
    true
  )
  where project_id = p_project_id
    and resource_kind = 'STYLE_PROFILE'
    and sync_deleted_at is null;

  select *
    into v_selected
  from public.story_styles
  where id = p_style_id
    and project_id = p_project_id;

  return v_selected;
end;
$$;

revoke all on function public.select_project_story_style(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.select_project_story_style(uuid, uuid)
      to service_role;
  end if;
end;
$$;
