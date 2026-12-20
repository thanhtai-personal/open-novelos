-- Supabase removes refresh credentials on sign-out, but issued access JWTs
-- remain cryptographically valid until expiry. Deny the signed-out session at
-- the NovelOS API without storing bearer tokens or refresh credentials.
create table if not exists public.revoked_auth_sessions (
  session_fingerprint text primary key check (session_fingerprint ~ '^[0-9a-f]{64}$'),
  revoked_at timestamptz not null default now()
);

alter table public.revoked_auth_sessions enable row level security;
revoke all on table public.revoked_auth_sessions from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.revoked_auth_sessions to service_role;
  end if;
end $$;
