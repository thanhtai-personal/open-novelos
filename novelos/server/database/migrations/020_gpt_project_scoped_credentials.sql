-- Bind every active GPT credential to exactly one story project.
-- Existing unscoped credentials cannot be assigned safely, so revoke them while
-- preserving their audit history. The author can issue replacement credentials
-- from the selected project in NovelOS Studio.

alter table public.gpt_access_credentials
  add column if not exists project_id uuid references public.projects(id) on delete cascade;

update public.gpt_access_credentials
set revoked_at = coalesce(revoked_at, now())
where project_id is null;

alter table public.gpt_access_credentials
  drop constraint if exists gpt_access_credentials_active_project_check;

alter table public.gpt_access_credentials
  add constraint gpt_access_credentials_active_project_check
  check (project_id is not null or revoked_at is not null);

create index if not exists idx_gpt_access_credentials_user_project_created
  on public.gpt_access_credentials(user_id, project_id, created_at desc);

create index if not exists idx_gpt_access_credentials_project_active_expiry
  on public.gpt_access_credentials(project_id, expires_at)
  where revoked_at is null;

comment on column public.gpt_access_credentials.project_id is
  'The only project this GPT credential may access. Null is allowed only for revoked legacy credentials.';
