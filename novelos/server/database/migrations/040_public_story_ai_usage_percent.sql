alter table public.stories
  add column if not exists ai_usage_percent smallint not null default 0;

alter table public.stories
  drop constraint if exists stories_ai_usage_percent_check;

alter table public.stories
  add constraint stories_ai_usage_percent_check
  check (ai_usage_percent between 0 and 100);

create or replace function public.publish_story_snapshot(
  p_project_id uuid,
  p_title text,
  p_summary text,
  p_cover_url text,
  p_chapters jsonb,
  p_show_ai_generated_label boolean,
  p_ai_usage_percent integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_ai_usage_percent is null or p_ai_usage_percent < 0 or p_ai_usage_percent > 100 then
    raise exception 'PUBLIC_STORY_AI_USAGE_PERCENT_INVALID';
  end if;

  v_result := public.publish_story_snapshot(
    p_project_id,
    p_title,
    p_summary,
    p_cover_url,
    p_chapters,
    p_show_ai_generated_label
  );

  update public.stories
  set ai_usage_percent = p_ai_usage_percent,
      updated_at = now()
  where project_id = p_project_id;

  return v_result;
end;
$$;

revoke execute on function public.publish_story_snapshot(uuid, text, text, text, jsonb, boolean, integer)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.publish_story_snapshot(uuid, text, text, text, jsonb, boolean, integer)
      to service_role;
  end if;
end;
$$;
