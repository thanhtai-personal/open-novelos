-- Private, system-wide learning from author-requested AI corrections.
-- Raw experiences are never exposed to author clients. Only the NestJS API,
-- using the service role, may capture them or expose them to administrators.

create table public.story_correction_experiences (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_user_id uuid not null references public.app_users(id) on delete restrict,
  request_id text not null check (length(request_id) between 1 and 200),
  task_type text not null check (length(task_type) between 1 and 100),
  document_kind text not null check (length(document_kind) between 1 and 100),
  source_ref text check (source_ref is null or length(source_ref) <= 1000),
  provider text check (provider is null or length(provider) <= 100),
  model text check (model is null or length(model) <= 200),
  author_prompt text not null check (length(author_prompt) between 1 and 20000),
  analysis_json jsonb,
  change_set_json jsonb,
  capture_status text not null default 'PENDING'
    check (capture_status in ('PENDING','CAPTURED','MISSING','INVALID','AI_FAILED')),
  is_truncated boolean not null default false,
  failure_code text check (failure_code is null or length(failure_code) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, request_id),
  check (jsonb_typeof(analysis_json) = 'object' or analysis_json is null),
  check (jsonb_typeof(change_set_json) = 'array' or change_set_json is null)
);

create table public.skill_synthesis_runs (
  id uuid primary key default gen_random_uuid(),
  requested_by_user_id uuid not null references public.app_users(id) on delete restrict,
  selection_json jsonb not null default '{}'::jsonb
    check (jsonb_typeof(selection_json) = 'object'),
  provider text check (provider is null or length(provider) <= 100),
  model text check (model is null or length(model) <= 200),
  execution_mode text check (execution_mode is null or length(execution_mode) <= 100),
  billing_project_id uuid references public.projects(id) on delete set null,
  approval_policy text not null default 'MANUAL'
    check (approval_policy in ('MANUAL','AI_ALLOWED')),
  status text not null default 'PENDING'
    check (status in ('PENDING','RUNNING','READY','COMPLETED','FAILED')),
  ai_authority_granted_by_user_id uuid references public.app_users(id) on delete set null,
  ai_authority_granted_at timestamptz,
  failure_code text check (failure_code is null or length(failure_code) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (approval_policy = 'MANUAL'
      and ai_authority_granted_by_user_id is null
      and ai_authority_granted_at is null)
    or
    (approval_policy = 'AI_ALLOWED'
      and ai_authority_granted_by_user_id is not null
      and ai_authority_granted_at is not null)
  )
);

create table public.skill_synthesis_run_experiences (
  run_id uuid not null references public.skill_synthesis_runs(id) on delete cascade,
  experience_id uuid not null references public.story_correction_experiences(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (run_id, experience_id)
);

create table public.skill_synthesis_proposals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.skill_synthesis_runs(id) on delete cascade,
  proposal_type text not null
    check (proposal_type in ('CREATE_SKILL','IMPROVE_SKILL','NO_CHANGE')),
  target_skill_id uuid references public.story_skills(id) on delete set null,
  expected_skill_version integer check (expected_skill_version is null or expected_skill_version > 0),
  proposed_bundle_json jsonb
    check (proposed_bundle_json is null or jsonb_typeof(proposed_bundle_json) = 'object'),
  evidence_json jsonb not null default '[]'::jsonb
    check (jsonb_typeof(evidence_json) = 'array'),
  rationale text not null default '',
  publish_recommended boolean not null default false,
  status text not null default 'DRAFT'
    check (status in ('DRAFT','APPROVED','REJECTED','AUTO_APPROVED','PUBLISHED','CONFLICT')),
  reviewed_by_user_id uuid references public.app_users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  ai_decision_json jsonb
    check (ai_decision_json is null or jsonb_typeof(ai_decision_json) = 'object'),
  published_skill_id uuid references public.story_skills(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (proposal_type = 'CREATE_SKILL'
      and target_skill_id is null
      and expected_skill_version is null
      and proposed_bundle_json is not null)
    or
    (proposal_type = 'IMPROVE_SKILL'
      and target_skill_id is not null
      and expected_skill_version is not null
      and proposed_bundle_json is not null)
    or
    (proposal_type = 'NO_CHANGE'
      and proposed_bundle_json is null)
  )
);

create index idx_story_correction_experiences_project_created
  on public.story_correction_experiences(project_id, created_at desc, id desc);
create index idx_story_correction_experiences_author_created
  on public.story_correction_experiences(author_user_id, created_at desc, id desc);
create index idx_story_correction_experiences_status_created
  on public.story_correction_experiences(capture_status, created_at desc, id desc);
create index idx_story_correction_experiences_provider_model
  on public.story_correction_experiences(provider, model, created_at desc);
create index idx_story_correction_experiences_analysis
  on public.story_correction_experiences using gin (analysis_json jsonb_path_ops);
create index idx_skill_synthesis_runs_status_created
  on public.skill_synthesis_runs(status, created_at desc, id desc);
create index idx_skill_synthesis_run_experiences_experience
  on public.skill_synthesis_run_experiences(experience_id, run_id);
create index idx_skill_synthesis_proposals_run_status
  on public.skill_synthesis_proposals(run_id, status, created_at, id);

drop trigger if exists touch_story_correction_experiences_updated_at
  on public.story_correction_experiences;
create trigger touch_story_correction_experiences_updated_at
before update on public.story_correction_experiences
for each row execute function public.touch_updated_at();

drop trigger if exists touch_skill_synthesis_runs_updated_at
  on public.skill_synthesis_runs;
create trigger touch_skill_synthesis_runs_updated_at
before update on public.skill_synthesis_runs
for each row execute function public.touch_updated_at();

drop trigger if exists touch_skill_synthesis_proposals_updated_at
  on public.skill_synthesis_proposals;
create trigger touch_skill_synthesis_proposals_updated_at
before update on public.skill_synthesis_proposals
for each row execute function public.touch_updated_at();

alter table public.story_correction_experiences enable row level security;
alter table public.skill_synthesis_runs enable row level security;
alter table public.skill_synthesis_run_experiences enable row level security;
alter table public.skill_synthesis_proposals enable row level security;

revoke all on table public.story_correction_experiences from public, anon, authenticated;
revoke all on table public.skill_synthesis_runs from public, anon, authenticated;
revoke all on table public.skill_synthesis_run_experiences from public, anon, authenticated;
revoke all on table public.skill_synthesis_proposals from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.story_correction_experiences to service_role;
    grant select, insert, update, delete on table public.skill_synthesis_runs to service_role;
    grant select, insert, update, delete on table public.skill_synthesis_run_experiences to service_role;
    grant select, insert, update, delete on table public.skill_synthesis_proposals to service_role;
  end if;
end;
$$;

-- Freeze an administrator-selected evidence set in the same transaction that
-- creates its synthesis run. The AI is invoked only after this RPC commits.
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
