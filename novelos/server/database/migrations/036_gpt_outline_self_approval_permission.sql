-- GPT self-approval is opt-in per credential and project-owner controlled.
-- It only covers outline and chapter-list proposals; prose/canon/entity proposals
-- continue through the normal author review inbox.

alter table public.gpt_access_credentials
  add column if not exists allow_outline_chapter_list_self_approval boolean not null default false;

create table if not exists public.gpt_workflow_permission_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  credential_id uuid not null references public.gpt_access_credentials(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  requested_scope text not null check (requested_scope = 'OUTLINE_AND_CHAPTER_LIST_SELF_APPROVAL'),
  reason text not null default '',
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED', 'REVOKED')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by_user_id uuid references public.app_users(id) on delete set null,
  check (length(reason) <= 1000)
);

create unique index if not exists idx_gpt_workflow_permission_pending_credential
  on public.gpt_workflow_permission_requests(credential_id, requested_scope)
  where status = 'PENDING';
create index if not exists idx_gpt_workflow_permission_project_status
  on public.gpt_workflow_permission_requests(project_id, status, requested_at desc);

alter table public.gpt_workflow_permission_requests enable row level security;
revoke all on table public.gpt_workflow_permission_requests from public, anon, authenticated;
grant select, insert, update on table public.gpt_workflow_permission_requests to service_role;

comment on column public.gpt_access_credentials.allow_outline_chapter_list_self_approval is
  'Project-owner grant for this credential to auto-approve only fresh GPT-created outline and chapter-list proposals.';

create or replace function public.request_gpt_outline_self_approval(
  p_project_id uuid,
  p_credential_id uuid,
  p_user_id uuid,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  credential_row public.gpt_access_credentials;
  request_row public.gpt_workflow_permission_requests;
begin
  select * into credential_row
  from public.gpt_access_credentials
  where id = p_credential_id
    and project_id = p_project_id
    and user_id = p_user_id
    and revoked_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'GPT_WORKFLOW_PERMISSION_CREDENTIAL_INVALID';
  end if;

  if credential_row.allow_outline_chapter_list_self_approval then
    return jsonb_build_object('status', 'APPROVED');
  end if;

  select * into request_row
  from public.gpt_workflow_permission_requests
  where credential_id = p_credential_id
    and requested_scope = 'OUTLINE_AND_CHAPTER_LIST_SELF_APPROVAL'
    and status = 'PENDING'
  order by requested_at desc
  limit 1;

  if found then
    return jsonb_build_object('requestId', request_row.id, 'status', request_row.status);
  end if;

  insert into public.gpt_workflow_permission_requests (
    project_id, credential_id, user_id, requested_scope, reason
  ) values (
    p_project_id,
    p_credential_id,
    p_user_id,
    'OUTLINE_AND_CHAPTER_LIST_SELF_APPROVAL',
    left(coalesce(p_reason, ''), 1000)
  ) returning * into request_row;

  return jsonb_build_object('requestId', request_row.id, 'status', request_row.status);
end;
$$;

revoke execute on function public.request_gpt_outline_self_approval(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.request_gpt_outline_self_approval(uuid, uuid, uuid, text)
  to service_role;

create or replace function public.decide_gpt_outline_self_approval(
  p_request_id uuid,
  p_project_id uuid,
  p_credential_id uuid,
  p_actor_user_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  request_row public.gpt_workflow_permission_requests;
  project_owner uuid;
  credential_row public.gpt_access_credentials;
  next_status text;
begin
  if p_decision not in ('APPROVE', 'REJECT', 'REVOKE') then
    raise exception 'GPT_WORKFLOW_PERMISSION_DECISION_INVALID';
  end if;

  select owner_user_id into project_owner
  from public.projects
  where id = p_project_id
  for update;
  if not found or project_owner is distinct from p_actor_user_id then
    raise exception 'GPT_WORKFLOW_PERMISSION_OWNER_REQUIRED';
  end if;

  select * into request_row
  from public.gpt_workflow_permission_requests
  where id = p_request_id and project_id = p_project_id
  for update;
  if not found then
    raise exception 'GPT_WORKFLOW_PERMISSION_REQUEST_NOT_FOUND';
  end if;
  if request_row.credential_id <> p_credential_id then
    raise exception 'GPT_WORKFLOW_PERMISSION_REQUEST_NOT_FOUND';
  end if;

  select * into credential_row
  from public.gpt_access_credentials
  where id = request_row.credential_id
    and project_id = p_project_id
    and user_id = request_row.user_id
  for update;
  if not found then
    raise exception 'GPT_WORKFLOW_PERMISSION_CREDENTIAL_INVALID';
  end if;

  if p_decision = 'REVOKE' then
    if request_row.status <> 'APPROVED'
       or not credential_row.allow_outline_chapter_list_self_approval then
      raise exception 'GPT_WORKFLOW_PERMISSION_NOT_GRANTED';
    end if;
    update public.gpt_access_credentials
    set allow_outline_chapter_list_self_approval = false
    where id = request_row.credential_id;
    next_status := 'REVOKED';
  else
    if request_row.status <> 'PENDING' then
      raise exception 'GPT_WORKFLOW_PERMISSION_NOT_PENDING';
    end if;
    if p_decision = 'APPROVE' then
      if credential_row.revoked_at is not null or credential_row.expires_at <= now() then
        raise exception 'GPT_WORKFLOW_PERMISSION_CREDENTIAL_INACTIVE';
      end if;
      update public.gpt_access_credentials
      set allow_outline_chapter_list_self_approval = true
      where id = request_row.credential_id;
      next_status := 'APPROVED';
    else
      next_status := 'REJECTED';
    end if;
  end if;

  update public.gpt_workflow_permission_requests
  set status = next_status,
      decided_at = now(),
      decided_by_user_id = p_actor_user_id
  where id = p_request_id;

  return jsonb_build_object(
    'requestId', p_request_id,
    'credentialId', request_row.credential_id,
    'status', next_status,
    'allowSelfApproval', next_status = 'APPROVED'
  );
end;
$$;

revoke execute on function public.decide_gpt_outline_self_approval(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.decide_gpt_outline_self_approval(uuid, uuid, uuid, uuid, text)
  to service_role;

-- The final approval rechecks the live grant and proposal ownership inside the
-- same database transaction, so a revoked credential cannot race an approval.
create or replace function public.approve_gpt_outline_proposal(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_credential_id uuid,
  p_expected_base_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  credential_row public.gpt_access_credentials%rowtype;
  review_row public.review_items%rowtype;
  document_row public.story_documents%rowtype;
  proposal_version public.story_document_versions%rowtype;
begin
  select * into credential_row
  from public.gpt_access_credentials
  where id = p_credential_id
    and project_id = p_project_id
    and user_id = p_reviewer_id
    and allow_outline_chapter_list_self_approval = true
    and revoked_at is null
    and expires_at > now()
  for update;
  if not found then
    raise exception 'GPT_OUTLINE_SELF_APPROVAL_DENIED';
  end if;

  select * into review_row
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if review_row.target_type <> 'DOCUMENT'
     or review_row.review_type <> 'OUTLINE_PROPOSAL'
     or review_row.created_by_type <> 'GPT' then
    raise exception 'GPT_OUTLINE_SELF_APPROVAL_TARGET_DENIED';
  end if;
  if review_row.status = 'APPROVED' then
    return jsonb_build_object('reviewId', p_review_id, 'status', 'APPROVED', 'alreadyApproved', true);
  end if;
  if review_row.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  select * into document_row
  from public.story_documents
  where id = review_row.target_id and project_id = p_project_id
  for update;
  if not found or document_row.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    raise exception 'GPT_OUTLINE_SELF_APPROVAL_TARGET_DENIED';
  end if;

  select * into proposal_version
  from public.story_document_versions
  where id = review_row.target_version_id and document_id = document_row.id
  for update;
  if not found then raise exception 'PROPOSED_VERSION_NOT_FOUND'; end if;
  if document_row.current_active_version_id is distinct from proposal_version.base_version_id
     or p_expected_base_version_id is distinct from proposal_version.base_version_id then
    raise exception 'STALE_PROPOSAL';
  end if;

  return public.submit_story_review_decision(
    p_project_id,
    p_review_id,
    p_reviewer_id,
    'APPROVED',
    p_expected_base_version_id,
    null,
    null,
    'GPT self-approved a fresh outline/chapter-list proposal under the project-owner grant.',
    '[]'::jsonb
  );
end;
$$;

revoke execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
  to service_role;
