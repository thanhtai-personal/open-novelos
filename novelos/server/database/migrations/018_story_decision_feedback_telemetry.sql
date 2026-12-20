-- Separate artifact decisions from explicit resource attribution and preserve a
-- durable event ledger for NovelOS craft telemetry.

create table if not exists public.story_artifact_decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  review_id uuid not null references public.review_items(id) on delete cascade,
  artifact_type text not null,
  artifact_id uuid not null,
  decision text not null check (decision in ('APPROVED', 'REJECTED')),
  reason_code text,
  reason_text text check (reason_text is null or char_length(reason_text) <= 4000),
  created_by uuid not null references public.app_users(id),
  created_by_type text not null default 'AUTHOR'
    check (created_by_type in ('AUTHOR', 'ADMIN', 'SYSTEM')),
  created_at timestamptz not null default now(),
  unique (review_id),
  check (
    (decision = 'APPROVED' and reason_code is null)
    or
    (decision = 'REJECTED' and reason_code in (
      'CANON_CONFLICT',
      'VOICE_MISMATCH',
      'LOW_ATTRACTION',
      'OVERTECHNICAL',
      'PACING',
      'CHARACTER_OOC',
      'POV_ERROR',
      'REPETITION',
      'STRUCTURE_WEAK',
      'WRONG_DIRECTION',
      'RESOURCE_MISMATCH',
      'AUTHOR_DIRECTION_CHANGE',
      'OTHER'
    ))
  )
);

create index if not exists idx_story_artifact_decisions_project_created
  on public.story_artifact_decisions(project_id, created_at desc);
create index if not exists idx_story_artifact_decisions_artifact
  on public.story_artifact_decisions(project_id, artifact_type, artifact_id);

create table if not exists public.story_resource_feedback (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null
    references public.story_artifact_decisions(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  resource_type text not null
    check (resource_type in ('SKILL', 'IDEA', 'MOTIF', 'REFERENCE')),
  resource_id text not null check (char_length(resource_id) between 1 and 300),
  effect text not null default 'UNKNOWN'
    check (effect in ('POSITIVE', 'NEGATIVE', 'NEUTRAL', 'UNKNOWN')),
  reason_code text,
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  unique (decision_id, resource_type, resource_id)
);

create index if not exists idx_story_resource_feedback_project_resource
  on public.story_resource_feedback(
    project_id,
    resource_type,
    resource_id,
    effect,
    created_at desc
  );
create index if not exists idx_story_resource_feedback_project_type_id
  on public.story_resource_feedback(project_id, resource_type, id);

create table if not exists public.story_resource_events (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id text,
  artifact_type text,
  artifact_id uuid,
  decision_id uuid
    references public.story_artifact_decisions(id) on delete cascade,
  resource_type text not null
    check (resource_type in ('SKILL', 'IDEA', 'MOTIF', 'REFERENCE')),
  resource_id text not null check (char_length(resource_id) between 1 and 300),
  resource_version integer,
  event_type text not null check (event_type in (
    'RETRIEVED',
    'RECOMMENDED',
    'SELECTED',
    'LOADED',
    'APPLIED',
    'APPROVED',
    'REJECTED',
    'POSITIVE_FEEDBACK',
    'NEGATIVE_FEEDBACK'
  )),
  reason_code text,
  metadata_json jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  occurred_at timestamptz not null default now()
);

create index if not exists idx_story_resource_events_project_resource
  on public.story_resource_events(
    project_id,
    resource_type,
    resource_id,
    event_type,
    occurred_at desc
  );
create index if not exists idx_story_resource_events_artifact
  on public.story_resource_events(project_id, artifact_type, artifact_id);
create index if not exists idx_story_resource_events_decision
  on public.story_resource_events(decision_id)
  where decision_id is not null;

create or replace view public.story_resource_telemetry
with (security_invoker = true)
as
select
  event.project_id,
  event.resource_type,
  event.resource_id,
  count(*) filter (where event.event_type = 'RETRIEVED') as retrieval_count,
  count(*) filter (where event.event_type = 'RECOMMENDED') as recommendation_count,
  count(*) filter (where event.event_type = 'SELECTED') as selected_count,
  count(*) filter (where event.event_type = 'LOADED') as loaded_count,
  count(*) filter (where event.event_type = 'APPLIED') as applied_count,
  count(*) filter (where event.event_type = 'APPROVED') as approved_count,
  count(*) filter (where event.event_type = 'REJECTED') as rejected_count,
  count(*) filter (where event.event_type = 'POSITIVE_FEEDBACK')
    as positive_feedback_count,
  count(*) filter (where event.event_type = 'NEGATIVE_FEEDBACK')
    as negative_feedback_count,
  (
    array_agg(event.reason_code order by event.occurred_at desc)
      filter (
        where event.reason_code is not null
          and event.event_type = 'NEGATIVE_FEEDBACK'
      )
  )[1:5] as recent_failure_reasons,
  (
    array_agg(event.reason_code order by event.occurred_at desc)
      filter (
        where event.reason_code is not null
          and event.event_type = 'REJECTED'
      )
  )[1:5] as recent_rejection_contexts,
  max(event.occurred_at) as last_event_at
from public.story_resource_events event
group by event.project_id, event.resource_type, event.resource_id;

comment on column public.story_resource_telemetry.rejected_count is
  'Artifact rejection co-occurrence; it is not negative resource feedback.';

alter table public.story_ideas
  add column if not exists rejected_reason_code text,
  add column if not exists rejected_reason_text text,
  add column if not exists rejected_at timestamptz;

comment on column public.story_resource_usage.review_outcome is
  'Outcome of the containing artifact only; never interpret as resource attribution.';
comment on table public.story_resource_feedback is
  'Explicit author attribution. UNKNOWN is the default and has no ranking effect.';

create or replace function public.track_story_resource_applied_event()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.story_resource_events (
    project_id,
    artifact_type,
    artifact_id,
    resource_type,
    resource_id,
    resource_version,
    event_type,
    metadata_json,
    dedupe_key,
    occurred_at
  )
  values (
    new.project_id,
    new.artifact_type,
    new.artifact_id,
    new.resource_type,
    new.resource_id::text,
    new.resource_version,
    'APPLIED',
    new.usage_json,
    'usage:' || new.id::text || ':APPLIED',
    new.created_at
  )
  on conflict (dedupe_key) do nothing;
  return new;
end;
$$;

drop trigger if exists track_story_resource_applied_event
  on public.story_resource_usage;
create trigger track_story_resource_applied_event
after insert on public.story_resource_usage
for each row execute function public.track_story_resource_applied_event();

insert into public.story_resource_events (
  project_id,
  artifact_type,
  artifact_id,
  resource_type,
  resource_id,
  resource_version,
  event_type,
  metadata_json,
  dedupe_key,
  occurred_at
)
select
  usage.project_id,
  usage.artifact_type,
  usage.artifact_id,
  usage.resource_type,
  usage.resource_id::text,
  usage.resource_version,
  'APPLIED',
  usage.usage_json,
  'usage:' || usage.id::text || ':APPLIED',
  usage.created_at
from public.story_resource_usage usage
on conflict (dedupe_key) do nothing;

create or replace function public.submit_story_review_decision(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_expected_base_version_id uuid default null,
  p_reason_code text default null,
  p_reason_text text default null,
  p_review_note text default null,
  p_resource_feedback jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
  v_result jsonb;
  v_decision_id uuid;
  v_artifact_type text;
  v_artifact_id uuid;
  v_feedback jsonb;
  v_resource_type text;
  v_resource_id text;
  v_effect text;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'INVALID_REVIEW_DECISION';
  end if;
  if p_decision = 'APPROVED' and p_reason_code is not null then
    raise exception 'APPROVAL_REASON_CODE_NOT_ALLOWED';
  end if;
  if p_decision = 'REJECTED' and (p_reason_code is null or p_reason_code not in (
    'CANON_CONFLICT',
    'VOICE_MISMATCH',
    'LOW_ATTRACTION',
    'OVERTECHNICAL',
    'PACING',
    'CHARACTER_OOC',
    'POV_ERROR',
    'REPETITION',
    'STRUCTURE_WEAK',
    'WRONG_DIRECTION',
    'RESOURCE_MISMATCH',
    'AUTHOR_DIRECTION_CHANGE',
    'OTHER'
  )) then
    raise exception 'REJECT_REASON_REQUIRED';
  end if;
  if char_length(coalesce(p_reason_text, '')) > 4000 then
    raise exception 'REJECT_REASON_TEXT_TOO_LONG';
  end if;
  if jsonb_typeof(coalesce(p_resource_feedback, '[]'::jsonb)) <> 'array' then
    raise exception 'INVALID_RESOURCE_FEEDBACK';
  end if;

  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id;

  if not found then
    raise exception 'REVIEW_NOT_FOUND';
  end if;

  if v_review.target_type = 'DOCUMENT' then
    v_artifact_type := 'DOCUMENT_VERSION';
    v_artifact_id := v_review.target_version_id;
  elsif v_review.target_type = 'ENTITY' then
    v_artifact_type := 'ENTITY_VERSION';
    v_artifact_id := v_review.target_version_id;
  else
    v_artifact_type := v_review.target_type;
    v_artifact_id := v_review.target_id;
  end if;

  for v_feedback in
    select value from jsonb_array_elements(coalesce(p_resource_feedback, '[]'::jsonb))
  loop
    v_resource_type := upper(coalesce(v_feedback->>'resourceType', ''));
    v_resource_id := btrim(coalesce(v_feedback->>'resourceId', ''));
    v_effect := upper(coalesce(v_feedback->>'effect', 'UNKNOWN'));

    if v_resource_type not in ('SKILL', 'IDEA', 'MOTIF')
      or v_resource_id = ''
      or v_effect not in ('POSITIVE', 'NEGATIVE', 'NEUTRAL', 'UNKNOWN')
      or char_length(coalesce(v_feedback->>'note', '')) > 2000
    then
      raise exception 'INVALID_RESOURCE_FEEDBACK';
    end if;

    if not exists (
      select 1
      from public.story_resource_usage usage
      where usage.project_id = p_project_id
        and usage.artifact_type = v_artifact_type
        and usage.artifact_id = v_artifact_id
        and usage.resource_type = v_resource_type
        and usage.resource_id::text = v_resource_id
    ) then
      raise exception 'RESOURCE_FEEDBACK_NOT_APPLIED';
    end if;
  end loop;

  if p_decision = 'APPROVED' then
    v_result := public.approve_story_review(
      p_project_id,
      p_review_id,
      p_reviewer_id,
      p_expected_base_version_id,
      p_review_note
    );
  else
    v_result := public.reject_story_review(
      p_project_id,
      p_review_id,
      p_reviewer_id,
      p_review_note
    );
  end if;

  insert into public.story_artifact_decisions (
    project_id,
    review_id,
    artifact_type,
    artifact_id,
    decision,
    reason_code,
    reason_text,
    created_by
  )
  values (
    p_project_id,
    p_review_id,
    v_artifact_type,
    v_artifact_id,
    p_decision,
    p_reason_code,
    nullif(btrim(coalesce(p_reason_text, '')), ''),
    p_reviewer_id
  )
  returning id into v_decision_id;

  insert into public.story_resource_feedback (
    decision_id,
    project_id,
    resource_type,
    resource_id,
    effect
  )
  select
    v_decision_id,
    p_project_id,
    usage.resource_type,
    usage.resource_id::text,
    'UNKNOWN'
  from public.story_resource_usage usage
  where usage.project_id = p_project_id
    and usage.artifact_type = v_artifact_type
    and usage.artifact_id = v_artifact_id;

  for v_feedback in
    select value from jsonb_array_elements(coalesce(p_resource_feedback, '[]'::jsonb))
  loop
    update public.story_resource_feedback
    set effect = upper(coalesce(v_feedback->>'effect', 'UNKNOWN')),
        reason_code = nullif(btrim(coalesce(v_feedback->>'reasonCode', '')), ''),
        note = nullif(btrim(coalesce(v_feedback->>'note', '')), '')
    where decision_id = v_decision_id
      and resource_type = upper(v_feedback->>'resourceType')
      and resource_id = btrim(v_feedback->>'resourceId');
  end loop;

  insert into public.story_resource_events (
    project_id,
    artifact_type,
    artifact_id,
    decision_id,
    resource_type,
    resource_id,
    resource_version,
    event_type,
    reason_code,
    dedupe_key
  )
  select
    p_project_id,
    v_artifact_type,
    v_artifact_id,
    v_decision_id,
    usage.resource_type,
    usage.resource_id::text,
    usage.resource_version,
    p_decision,
    p_reason_code,
    'decision:' || v_decision_id::text || ':' || usage.resource_type || ':' ||
      usage.resource_id::text || ':' || p_decision
  from public.story_resource_usage usage
  where usage.project_id = p_project_id
    and usage.artifact_type = v_artifact_type
    and usage.artifact_id = v_artifact_id
  on conflict (dedupe_key) do nothing;

  insert into public.story_resource_events (
    project_id,
    artifact_type,
    artifact_id,
    decision_id,
    resource_type,
    resource_id,
    event_type,
    reason_code,
    metadata_json,
    dedupe_key
  )
  select
    feedback.project_id,
    v_artifact_type,
    v_artifact_id,
    feedback.decision_id,
    feedback.resource_type,
    feedback.resource_id,
    case feedback.effect
      when 'POSITIVE' then 'POSITIVE_FEEDBACK'
      else 'NEGATIVE_FEEDBACK'
    end,
    feedback.reason_code,
    jsonb_build_object('note', feedback.note),
    'feedback:' || feedback.id::text || ':' || feedback.effect
  from public.story_resource_feedback feedback
  where feedback.decision_id = v_decision_id
    and feedback.effect in ('POSITIVE', 'NEGATIVE')
  on conflict (dedupe_key) do nothing;

  if p_decision = 'REJECTED' and v_review.target_type = 'IDEA' then
    update public.story_ideas
    set rejected_reason_code = p_reason_code,
        rejected_reason_text = nullif(btrim(coalesce(p_reason_text, '')), ''),
        rejected_at = now()
    where id = v_review.target_id and project_id = p_project_id;
  end if;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata,
    project_id,
    actor_type,
    actor_external_id,
    story_target_type,
    story_target_id,
    payload_json
  )
  values (
    p_reviewer_id,
    'story.review.decision_feedback',
    'story_review',
    p_review_id,
    jsonb_build_object(
      'decisionId', v_decision_id,
      'decision', p_decision,
      'reasonCode', p_reason_code
    ),
    p_project_id,
    'AUTHOR',
    p_reviewer_id::text,
    v_review.target_type,
    v_review.target_id::text,
    jsonb_build_object(
      'decisionId', v_decision_id,
      'decision', p_decision,
      'reasonCode', p_reason_code,
      'reasonText', p_reason_text,
      'resourceFeedbackCount', jsonb_array_length(coalesce(p_resource_feedback, '[]'::jsonb))
    )
  );

  return v_result || jsonb_build_object(
    'decisionId', v_decision_id,
    'reasonCode', p_reason_code
  );
end;
$$;

alter table public.story_artifact_decisions enable row level security;
alter table public.story_resource_feedback enable row level security;
alter table public.story_resource_events enable row level security;

revoke all on table public.story_artifact_decisions from public, anon, authenticated;
revoke all on table public.story_resource_feedback from public, anon, authenticated;
revoke all on table public.story_resource_events from public, anon, authenticated;
revoke all on table public.story_resource_telemetry from public, anon, authenticated;
revoke execute on function public.track_story_resource_applied_event()
  from public, anon, authenticated;
revoke execute on function public.submit_story_review_decision(
  uuid, uuid, uuid, text, uuid, text, text, text, jsonb
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.story_artifact_decisions to service_role;
    grant select, insert, update, delete
      on table public.story_resource_feedback to service_role;
    grant select, insert, update, delete
      on table public.story_resource_events to service_role;
    grant select on table public.story_resource_telemetry to service_role;
    grant usage, select
      on sequence public.story_resource_events_id_seq to service_role;
    grant execute on function public.submit_story_review_decision(
      uuid, uuid, uuid, text, uuid, text, text, text, jsonb
    ) to service_role;
  end if;
end;
$$;
