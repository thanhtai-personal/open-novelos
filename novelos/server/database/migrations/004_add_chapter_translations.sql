create table if not exists public.chapter_translations (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  language text not null
    check (language in ('vi', 'en', 'ko', 'ja', 'zh', 'th')),
  title text not null,
  content text not null,
  excerpt text,
  is_ai_translated boolean not null default false,
  content_hash text,
  edited_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chapter_id, language)
);

alter table public.chapter_translations enable row level security;

insert into public.chapter_translations (
  chapter_id,
  language,
  title,
  content,
  excerpt,
  is_ai_translated,
  content_hash,
  edited_by,
  created_at,
  updated_at
)
select
  id,
  'vi',
  title,
  content,
  excerpt,
  false,
  content_hash,
  edited_by,
  coalesce(published_at, updated_at, now()),
  updated_at
from public.chapters
where content is not null
on conflict (chapter_id, language) do nothing;

create index if not exists idx_chapter_translations_language
  on public.chapter_translations(language);

create index if not exists idx_chapter_translations_chapter_language
  on public.chapter_translations(chapter_id, language);

drop trigger if exists touch_chapter_translations_updated_at on public.chapter_translations;
create trigger touch_chapter_translations_updated_at
before update on public.chapter_translations
for each row execute function public.touch_updated_at();
