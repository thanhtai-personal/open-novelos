-- Project-level opt-out for NovelOS' private correction-learning pipeline.
-- New and existing projects remain enabled by default per product requirement.
alter table public.projects
  add column if not exists ai_supporter_learning_enabled boolean not null default true,
  add column if not exists ai_supporter_learning_updated_at timestamptz;

comment on column public.projects.ai_supporter_learning_enabled is
  'Whether correction experiences from this project may be used in NovelOS system-wide AI supporter learning.';
comment on column public.projects.ai_supporter_learning_updated_at is
  'Last time the project owner changed the AI supporter learning preference.';

-- Serialize capture against preference changes. If an opt-out commits first,
-- capture returns skipped; otherwise the capture finishes before opt-out.
create or replace function public.capture_story_correction_experience(
  p_project_id uuid,
  p_author_user_id uuid,
  p_request_id text,
  p_task_type text,
  p_document_kind text,
  p_source_ref text,
  p_provider text,
  p_model text,
  p_author_prompt text,
  p_analysis_json jsonb,
  p_change_set_json jsonb,
  p_capture_status text,
  p_is_truncated boolean,
  p_failure_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_experience public.story_correction_experiences%rowtype;
begin
  select project_row.ai_supporter_learning_enabled into v_enabled
  from public.projects project_row
  where project_row.id = p_project_id
  for share;

  if coalesce(v_enabled, false) is not true then
    return jsonb_build_object(
      'id', null,
      'request_id', p_request_id,
      'capture_status', p_capture_status,
      'updated_at', now(),
      'skipped', true,
      'reason', 'AUTHOR_OPTED_OUT'
    );
  end if;

  insert into public.story_correction_experiences (
    project_id, author_user_id, request_id, task_type, document_kind,
    source_ref, provider, model, author_prompt, analysis_json,
    change_set_json, capture_status, is_truncated, failure_code
  ) values (
    p_project_id, p_author_user_id, p_request_id, p_task_type, p_document_kind,
    p_source_ref, p_provider, p_model, p_author_prompt, p_analysis_json,
    p_change_set_json, p_capture_status, p_is_truncated, p_failure_code
  ) on conflict (project_id, request_id) do nothing;

  if p_capture_status <> 'PENDING' then
    update public.story_correction_experiences set
      task_type = p_task_type,
      document_kind = p_document_kind,
      source_ref = p_source_ref,
      provider = p_provider,
      model = p_model,
      author_prompt = p_author_prompt,
      analysis_json = p_analysis_json,
      change_set_json = p_change_set_json,
      capture_status = p_capture_status,
      is_truncated = p_is_truncated,
      failure_code = p_failure_code
    where project_id = p_project_id
      and request_id = p_request_id
      and capture_status = 'PENDING';
  end if;

  select * into v_experience
  from public.story_correction_experiences
  where project_id = p_project_id and request_id = p_request_id;

  return jsonb_build_object(
    'id', v_experience.id,
    'request_id', v_experience.request_id,
    'capture_status', v_experience.capture_status,
    'updated_at', v_experience.updated_at,
    'skipped', false
  );
end;
$$;

revoke execute on function public.capture_story_correction_experience(
  uuid, uuid, text, text, text, text, text, text, text, jsonb, jsonb, text, boolean, text
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.capture_story_correction_experience(
      uuid, uuid, text, text, text, text, text, text, text, jsonb, jsonb, text, boolean, text
    ) to service_role;
  end if;
end;
$$;

-- Freeze only evidence that is eligible at the moment the admin creates a run.
-- The service also rechecks eligibility immediately before reading evidence for
-- the external AI request, so an opt-out after run creation is respected.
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
