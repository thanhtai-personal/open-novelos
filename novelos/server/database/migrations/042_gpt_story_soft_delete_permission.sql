alter table public.gpt_access_credentials
  add column if not exists allow_story_soft_delete boolean not null default false;

create index if not exists idx_story_documents_trash
  on public.story_documents(project_id, sync_deleted_at)
  where sync_deleted_at is not null;

create index if not exists idx_story_entities_trash
  on public.story_entities(project_id, sync_deleted_at)
  where sync_deleted_at is not null;

create index if not exists idx_story_ideas_trash
  on public.story_ideas(project_id, sync_deleted_at)
  where sync_deleted_at is not null;

create index if not exists idx_story_skills_trash
  on public.story_skills(project_id, sync_deleted_at)
  where sync_deleted_at is not null;
