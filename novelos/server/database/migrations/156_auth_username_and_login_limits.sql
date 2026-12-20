-- Username is an optional login alias. Supabase Auth remains the password store.
-- Apply to the selected NovelOS project only after review; do not run against
-- an old/primary project by default.

alter table public.app_users
  add column if not exists username text,
  add column if not exists is_test_account boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.app_users'::regclass
      and conname = 'app_users_username_format_check'
  ) then
    alter table public.app_users
      add constraint app_users_username_format_check
      check (username is null or username ~ '^[a-z][a-z0-9_]{2,31}$');
  end if;
end;
$$;

create unique index if not exists app_users_username_unique
  on public.app_users (username) where username is not null;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  source_site text := case
    when new.raw_user_meta_data ->> 'registration_site' in ('novelos', 'demo_story')
      then new.raw_user_meta_data ->> 'registration_site'
    else 'unknown'
  end;
  requested_username text := lower(new.raw_user_meta_data ->> 'username');
begin
  insert into public.app_users (
    id, email, display_name, registration_site, email_verified_at, username
  )
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'display_name',
    source_site,
    new.email_confirmed_at,
    case when requested_username ~ '^[a-z][a-z0-9_]{2,31}$'
      then requested_username else null end
  )
  on conflict (id) do update
  set email = excluded.email,
      email_verified_at = excluded.email_verified_at;

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

-- Atomic counters shared across API instances; keys are SHA-256 digests of
-- normalized IP/account identifiers, never plaintext credentials or PII.
create table if not exists public.auth_login_attempts (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  attempts integer not null check (attempts > 0),
  expires_at timestamptz not null
);

create index if not exists auth_login_attempts_expires_at_idx
  on public.auth_login_attempts (expires_at);

alter table public.auth_login_attempts enable row level security;
revoke all on public.auth_login_attempts from public, anon, authenticated;
grant select, insert, update on public.auth_login_attempts to service_role;

create or replace function public.consume_auth_login_attempt(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  next_attempts integer;
begin
  if p_key_hash !~ '^[a-f0-9]{64}$'
    or p_limit not between 1 and 100
    or p_window_seconds not between 1 and 86400 then
    raise exception 'Invalid login limit parameters';
  end if;

  insert into public.auth_login_attempts (key_hash, attempts, expires_at)
  values (p_key_hash, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key_hash) do update
  set attempts = case
        when public.auth_login_attempts.expires_at <= now() then 1
        else public.auth_login_attempts.attempts + 1
      end,
      expires_at = case
        when public.auth_login_attempts.expires_at <= now()
          then now() + make_interval(secs => p_window_seconds)
        else public.auth_login_attempts.expires_at
      end
  returning attempts into next_attempts;

  return next_attempts <= p_limit;
end;
$$;

revoke all on function public.consume_auth_login_attempt(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_auth_login_attempt(text, integer, integer)
  to service_role;

-- Verification after applying on the approved project:
-- select username, is_test_account from public.app_users limit 1;
-- select has_function_privilege('anon', 'public.consume_auth_login_attempt(text,integer,integer)', 'EXECUTE'); -- false
-- Retention: periodically remove expired auth_login_attempts rows with an
-- operator-approved maintenance job; this migration performs no data deletion.
