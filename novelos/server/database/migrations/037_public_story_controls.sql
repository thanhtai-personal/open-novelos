-- Add explicit, author-controlled public visibility without overloading the story lifecycle status.
-- Existing reader-visible stories stay visible after migration; new stories default private.

alter table public.stories
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists is_public boolean not null default false,
  add column if not exists show_ai_generated_label boolean not null default false,
  add column if not exists public_published_at timestamptz,
  add column if not exists hero_url text,
  add column if not exists public_world_intro text,
  add column if not exists public_characters jsonb not null default '[]'::jsonb;

-- The current NovelOS registry uses the same stable slug for project and publishing story.
-- Link existing rows non-destructively when that relationship is unambiguous.
update public.stories story
set project_id = project.id
from public.projects project
where story.project_id is null
  and project.slug = story.slug;

-- Preserve the reader behavior that existed before this migration.
update public.stories
set is_public = true,
    public_published_at = coalesce(public_published_at, started_at, created_at)
where status in ('serializing', 'paused', 'completed', 'editing');

create index if not exists idx_stories_public_updated
  on public.stories(updated_at desc)
  where is_public = true;

create index if not exists idx_stories_project_id
  on public.stories(project_id)
  where project_id is not null;

comment on column public.stories.is_public is
  'Explicit author-controlled reader visibility. Independent from the story lifecycle status.';
comment on column public.stories.show_ai_generated_label is
  'Author-controlled disclosure that the story is fully AI-written. Never inferred from AI usage.';
comment on column public.stories.public_characters is
  'Author-curated public character projection only. Private story_entities remain service-only.';
