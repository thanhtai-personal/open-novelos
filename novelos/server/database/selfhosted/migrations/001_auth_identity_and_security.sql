-- SelfHosted-only bootstrap for identity-linked business data.
-- Supabase Auth remains the identity provider; this database deliberately has
-- no auth schema, auth.users foreign key, Auth trigger, PostgREST roles, or RLS.
-- The NestJS API verifies Supabase-issued tokens before using these tables.

create table if not exists public.app_users (
  id uuid primary key,
  email text,
  username text,
  is_test_account boolean not null default false,
  display_name text,
  avatar_url text,
  role text not null default 'reader'
    check (role in ('reader', 'editor', 'admin')),
  status text not null default 'active'
    check (status in ('active', 'locked', 'disabled')),
  status_reason text,
  status_updated_at timestamptz,
  email_verified_at timestamptz,
  last_login_at timestamptz,
  registration_site text not null default 'unknown',
  vietnamese_author_conversation_enabled boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_users_username_format_check
    check (username is null or username ~ '^[a-z][a-z0-9_]{2,31}$')
);

create unique index if not exists app_users_username_unique
  on public.app_users (username)
  where username is not null;

create table if not exists public.app_user_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists app_user_login_events_user_created_idx
  on public.app_user_login_events (user_id, created_at desc);

create table if not exists public.revoked_auth_sessions (
  session_fingerprint text primary key
    check (session_fingerprint ~ '^[0-9a-f]{64}$'),
  revoked_at timestamptz not null default now()
);

create table if not exists public.auth_login_attempts (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  attempts integer not null check (attempts > 0),
  expires_at timestamptz not null
);

create index if not exists auth_login_attempts_expires_at_idx
  on public.auth_login_attempts (expires_at);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.app_users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create table if not exists public.author_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  requested_role text not null default 'editor'
    check (requested_role = 'editor'),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text
    check (review_note is null or char_length(review_note) <= 2000)
);

create unique index if not exists author_access_requests_one_pending
  on public.author_access_requests (user_id)
  where status = 'PENDING';

create index if not exists author_access_requests_status_requested_idx
  on public.author_access_requests (status, requested_at desc);

revoke all on public.app_users,
  public.app_user_login_events,
  public.revoked_auth_sessions,
  public.auth_login_attempts,
  public.author_access_requests,
  public.audit_logs
from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'grant usage on schema public to novelos_app';
    -- Re-running this bootstrap must not retain an earlier broad grant set.
    execute 'revoke all on public.app_users, public.app_user_login_events, public.revoked_auth_sessions, public.auth_login_attempts, public.author_access_requests, public.audit_logs from novelos_app';

    -- Grant only the operations exercised by AuthRepository.
    execute 'grant select, insert, update, delete on public.app_users to novelos_app';
    execute 'grant select, insert on public.app_user_login_events to novelos_app';
    execute 'grant select, insert, update on public.revoked_auth_sessions to novelos_app';
    execute 'grant select, insert, update on public.auth_login_attempts to novelos_app';
    execute 'grant select, insert, update on public.author_access_requests to novelos_app';
    execute 'grant insert on public.audit_logs to novelos_app';
  end if;
end;
$grant_runtime$;
