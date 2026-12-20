-- Bounded, server-only staging for large Local -> Cloud sync payloads.
-- The final story record is written only after every chunk and its SHA-256 match.

create table if not exists public.workspace_sync_upload_chunks (
  upload_id uuid not null,
  chunk_index integer not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_user_id uuid not null references public.app_users(id) on delete cascade,
  record_sync_id uuid not null,
  total_chunks integer not null,
  payload_hash text not null,
  chunk_base64 text not null,
  expires_at timestamptz not null default (now() + interval '1 hour'),
  created_at timestamptz not null default now(),
  primary key (upload_id, project_id, owner_user_id, chunk_index),
  constraint workspace_sync_upload_chunk_index_check
    check (chunk_index >= 0 and chunk_index < 256),
  constraint workspace_sync_upload_total_chunks_check
    check (total_chunks between 1 and 256 and chunk_index < total_chunks),
  constraint workspace_sync_upload_payload_hash_check
    check (payload_hash ~ '^[a-f0-9]{64}$'),
  constraint workspace_sync_upload_chunk_size_check
    check (char_length(chunk_base64) <= 70000)
);

create index if not exists idx_workspace_sync_upload_chunks_expiry
  on public.workspace_sync_upload_chunks(expires_at);

create index if not exists idx_workspace_sync_upload_chunks_project
  on public.workspace_sync_upload_chunks(project_id);

create index if not exists idx_workspace_sync_upload_chunks_owner
  on public.workspace_sync_upload_chunks(owner_user_id);

alter table public.workspace_sync_upload_chunks enable row level security;

revoke all on table public.workspace_sync_upload_chunks from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.workspace_sync_upload_chunks
      to service_role;
  end if;
end;
$$;
