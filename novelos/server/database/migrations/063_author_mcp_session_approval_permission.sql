-- Approval is a sensitive NovelOS Author capability granted by the project
-- owner for one ChatGPT conversation, one OAuth client, and one project.
-- It is deliberately separate from the durable OAuth connection grant.
create table if not exists public.author_mcp_session_permissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  oauth_client_id text not null,
  chat_session_hash text not null,
  permission text not null check (permission = 'review.approve'),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  revoked_at timestamptz,
  constraint author_mcp_session_permissions_session_hash_check
    check (chat_session_hash ~ '^[a-f0-9]{64}$'),
  constraint author_mcp_session_permissions_client_id_check
    check (length(oauth_client_id) between 1 and 200)
);

create unique index if not exists idx_author_mcp_session_permissions_scope
  on public.author_mcp_session_permissions
    (project_id, user_id, oauth_client_id, chat_session_hash, permission);
create index if not exists idx_author_mcp_session_permissions_expiry
  on public.author_mcp_session_permissions(expires_at)
  where revoked_at is null;

alter table public.author_mcp_session_permissions enable row level security;
revoke all on table public.author_mcp_session_permissions from public, anon, authenticated;
grant select, insert, update on table public.author_mcp_session_permissions to service_role;

comment on table public.author_mcp_session_permissions is
  'Short-lived approval grants bound to a NovelOS author, Cloud project, OAuth client, and anonymized ChatGPT conversation session.';

create or replace function public.grant_author_mcp_session_approval(
  p_project_id uuid,
  p_user_id uuid,
  p_oauth_client_id text,
  p_chat_session_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  permission_row public.author_mcp_session_permissions%rowtype;
begin
  if length(coalesce(p_oauth_client_id, '')) not between 1 and 200
     or coalesce(p_chat_session_hash, '') !~ '^[a-f0-9]{64}$' then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_INPUT_INVALID';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_user_id
  ) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;

  insert into public.author_mcp_session_permissions (
    project_id, user_id, oauth_client_id, chat_session_hash, permission,
    granted_at, expires_at, revoked_at
  ) values (
    p_project_id, p_user_id, p_oauth_client_id, p_chat_session_hash,
    'review.approve', now(), now() + interval '24 hours', null
  )
  on conflict (project_id, user_id, oauth_client_id, chat_session_hash, permission)
  do update set granted_at = now(), expires_at = now() + interval '24 hours', revoked_at = null
  returning * into permission_row;

  return jsonb_build_object(
    'granted', true,
    'scope', permission_row.permission,
    'expiresAt', permission_row.expires_at
  );
end;
$$;

revoke execute on function public.grant_author_mcp_session_approval(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.grant_author_mcp_session_approval(uuid, uuid, text, text)
  to service_role;

create or replace function public.revoke_author_mcp_session_approval(
  p_project_id uuid,
  p_user_id uuid,
  p_oauth_client_id text,
  p_chat_session_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_user_id
  ) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  update public.author_mcp_session_permissions
  set revoked_at = now()
  where project_id = p_project_id
    and user_id = p_user_id
    and oauth_client_id = p_oauth_client_id
    and chat_session_hash = p_chat_session_hash
    and permission = 'review.approve'
    and revoked_at is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('revoked', v_count > 0, 'scope', 'review.approve');
end;
$$;

revoke execute on function public.revoke_author_mcp_session_approval(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.revoke_author_mcp_session_approval(uuid, uuid, text, text)
  to service_role;

-- The grant and review decision are checked in one transaction. Approval uses
-- the existing author review decision function, preserving stale-version and
-- review invariants, but the MCP caller can never publish a chapter.
create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_oauth_client_id text,
  p_chat_session_hash text,
  p_expected_base_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
begin
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_reviewer_id
  ) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  perform 1
  from public.author_mcp_session_permissions permission_row
  where permission_row.project_id = p_project_id
    and permission_row.user_id = p_reviewer_id
    and permission_row.oauth_client_id = p_oauth_client_id
    and permission_row.chat_session_hash = p_chat_session_hash
    and permission_row.permission = 'review.approve'
    and permission_row.revoked_at is null
    and permission_row.expires_at > now()
  for share;
  if not found then
    raise exception 'AUTHOR_MCP_SESSION_APPROVAL_REQUIRED';
  end if;

  select * into v_review
  from public.review_items review_row
  where review_row.id = p_review_id
    and review_row.project_id = p_project_id
  for update;
  if not found then
    raise exception 'REVIEW_NOT_FOUND';
  end if;
  if v_review.status <> 'PENDING_REVIEW'
     or v_review.target_type <> 'DOCUMENT'
     or v_review.target_version_id is null then
    raise exception 'MCP_SESSION_APPROVAL_TARGET_DENIED';
  end if;

  return public.submit_story_review_decision(
    p_project_id,
    p_review_id,
    p_reviewer_id,
    'APPROVED',
    p_expected_base_version_id,
    null,
    null,
    'Approved through NovelOS Author MCP under the author-granted session permission.',
    '[]'::jsonb
  );
end;
$$;

revoke execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
  to service_role;
