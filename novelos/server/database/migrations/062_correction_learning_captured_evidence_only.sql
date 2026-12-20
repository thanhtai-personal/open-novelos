-- Only completed, valid correction captures are eligible as synthesis evidence.
-- Keep incomplete/failed captures available to admins for diagnostics, but do not
-- freeze them into a run that can send their contents to an AI provider.
create or replace function public.create_skill_synthesis_run(
  p_requested_by_user_id uuid,
  p_experience_ids uuid[],
  p_selection_json jsonb,
  p_provider text,
  p_model text,
  p_execution_mode text,
  p_billing_project_id uuid,
  p_approval_policy text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.skill_synthesis_runs%rowtype;
  v_requested_count integer;
  v_distinct_count integer;
begin
  v_requested_count := coalesce(cardinality(p_experience_ids), 0);
  select count(*) into v_distinct_count
  from (
    select distinct selected_id
    from unnest(p_experience_ids) as selected(selected_id)
  ) distinct_ids;

  if v_requested_count < 1 or v_requested_count > 500 or v_distinct_count <> v_requested_count then
    raise exception 'INVALID_SYNTHESIS_EXPERIENCE_SET';
  end if;
  if p_approval_policy not in ('MANUAL', 'AI_ALLOWED') then
    raise exception 'INVALID_SYNTHESIS_APPROVAL_POLICY';
  end if;
  if not exists (
    select 1 from public.app_users
    where id = p_requested_by_user_id and role = 'admin' and status = 'active'
  ) then
    raise exception 'ADMIN_ACCESS_DENIED';
  end if;
  if exists (
    select 1
    from unnest(p_experience_ids) as selected(selected_id)
    left join public.story_correction_experiences experience_row on experience_row.id = selected.selected_id
    where experience_row.id is null
  ) then
    raise exception 'SYNTHESIS_EXPERIENCE_NOT_FOUND';
  end if;
  if exists (
    select 1
    from unnest(p_experience_ids) as selected(selected_id)
    join public.story_correction_experiences experience_row on experience_row.id = selected.selected_id
    where experience_row.capture_status <> 'CAPTURED'
  ) then
    raise exception 'SYNTHESIS_EVIDENCE_NOT_CAPTURED';
  end if;
  if exists (
    select 1
    from unnest(p_experience_ids) as selected(selected_id)
    join public.story_correction_experiences experience_row on experience_row.id = selected.selected_id
    join public.projects project_row on project_row.id = experience_row.project_id
    where project_row.ai_supporter_learning_enabled is not true
  ) then
    raise exception 'SYNTHESIS_PROJECT_OPTED_OUT';
  end if;

  insert into public.skill_synthesis_runs (
    requested_by_user_id,
    selection_json,
    provider,
    model,
    execution_mode,
    billing_project_id,
    approval_policy,
    status,
    ai_authority_granted_by_user_id,
    ai_authority_granted_at
  ) values (
    p_requested_by_user_id,
    p_selection_json,
    p_provider,
    p_model,
    p_execution_mode,
    p_billing_project_id,
    p_approval_policy,
    'PENDING',
    case when p_approval_policy = 'AI_ALLOWED' then p_requested_by_user_id else null end,
    case when p_approval_policy = 'AI_ALLOWED' then now() else null end
  ) returning * into v_run;

  insert into public.skill_synthesis_run_experiences (run_id, experience_id)
  select v_run.id, selected.selected_id
  from unnest(p_experience_ids) as selected(selected_id);

  return to_jsonb(v_run);
end;
$$;

revoke execute on function public.create_skill_synthesis_run(
  uuid, uuid[], jsonb, text, text, text, uuid, text
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_skill_synthesis_run(
      uuid, uuid[], jsonb, text, text, text, uuid, text
    ) to service_role;
  end if;
end;
$$;
