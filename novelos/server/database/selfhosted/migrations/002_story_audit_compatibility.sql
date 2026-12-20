-- Preserve the Story audit event shape used by NovelOS workflows while
-- moving audit storage to SelfHosted. project_id intentionally has no FK here:
-- the business project schema is migrated in a later, separately verified step.

alter table public.audit_logs
  add column if not exists project_id uuid,
  add column if not exists actor_type text,
  add column if not exists actor_external_id text,
  add column if not exists story_target_type text,
  add column if not exists story_target_id text,
  add column if not exists payload_json jsonb;

create index if not exists audit_logs_project_action_created_idx
  on public.audit_logs (project_id, action, created_at desc);

create index if not exists audit_logs_entity_created_idx
  on public.audit_logs (entity_type, entity_id, created_at desc);

-- Admin views and Story GPT receipt reconstruction need read access. Writes
-- remain append-only for the runtime role.
revoke all on public.audit_logs from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.audit_logs from novelos_app';
    execute 'grant select, insert on public.audit_logs to novelos_app';
  end if;
end;
$grant_runtime$;
