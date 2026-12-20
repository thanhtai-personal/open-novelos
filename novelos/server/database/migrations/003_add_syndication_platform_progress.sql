create table if not exists public.syndication_platform_progress (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  platform text not null,
  last_published_chapter integer not null default 0 check (last_published_chapter >= 0),
  last_published_at timestamptz,
  status text not null default 'active'
    check (status in ('active', 'paused', 'error')),
  note text,
  actor_id uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (story_id, platform)
);

create unique index if not exists idx_syndications_chapter_platform_version
  on public.syndications(chapter_id, platform, version);

create index if not exists idx_syndication_platform_progress_story
  on public.syndication_platform_progress(story_id, platform);
