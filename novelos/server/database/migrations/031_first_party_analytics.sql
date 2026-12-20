-- First-party product analytics. Events are append-only and can only be
-- written/read through the trusted Nest API service role.

create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_name text not null check (length(event_name) between 1 and 80),
  event_version integer not null default 1 check (event_version between 1 and 100),
  user_id uuid references public.app_users(id) on delete set null,
  anonymous_id uuid not null,
  session_id uuid not null,
  project_id text,
  chapter_id text,
  source text not null check (source in ('web', 'api')),
  route text not null check (length(route) between 1 and 500),
  properties jsonb not null default '{}'::jsonb
    check (jsonb_typeof(properties) = 'object')
    check (octet_length(properties::text) <= 4096),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index if not exists idx_analytics_events_occurred_at
  on public.analytics_events(occurred_at desc);
create index if not exists idx_analytics_events_name_occurred
  on public.analytics_events(event_name, occurred_at desc);
create index if not exists idx_analytics_events_user_occurred
  on public.analytics_events(user_id, occurred_at desc)
  where user_id is not null;
create index if not exists idx_analytics_events_project_occurred
  on public.analytics_events(project_id, occurred_at desc)
  where project_id is not null;
create index if not exists idx_analytics_events_session
  on public.analytics_events(session_id);

alter table public.analytics_events enable row level security;
revoke all on table public.analytics_events from public, anon, authenticated;
grant select, insert on table public.analytics_events to service_role;
grant usage, select on sequence public.analytics_events_id_seq to service_role;
