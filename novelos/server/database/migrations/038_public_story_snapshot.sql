-- Reader-facing public data is a Cloud projection independent from the author's active Local/Cloud source.
-- Publishing a snapshot updates story metadata and the complete set of public chapters atomically.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-covers', 'story-covers', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.publish_story_snapshot(
  p_project_id uuid, p_title text, p_summary text, p_cover_url text, p_chapters jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects;
  v_story public.stories;
  v_author_name text;
  v_chapter jsonb;
  v_number integer;
  v_title text;
  v_content text;
  v_excerpt text;
  v_slug text;
  v_count integer := 0;
begin
  if nullif(trim(p_title), '') is null then raise exception 'PUBLIC_STORY_TITLE_REQUIRED'; end if;
  if nullif(trim(p_summary), '') is null then raise exception 'PUBLIC_STORY_SUMMARY_REQUIRED'; end if;
  if nullif(trim(p_cover_url), '') is null then raise exception 'PUBLIC_STORY_COVER_REQUIRED'; end if;
  if p_chapters is null or jsonb_typeof(p_chapters) <> 'array' then raise exception 'PUBLIC_STORY_CHAPTERS_INVALID'; end if;

  select * into v_project from public.projects where id = p_project_id;
  if not found then raise exception 'PUBLIC_PROJECT_NOT_FOUND'; end if;

  select * into v_story from public.stories where project_id = p_project_id for update;
  if not found then
    -- Older reader rows predate project_id. Adopt the matching slug instead of
    -- creating a duplicate story that would violate stories.slug uniqueness.
    select * into v_story from public.stories where slug = v_project.slug for update;
    if found then
      update public.stories
      set project_id = v_project.id, updated_at = now()
      where id = v_story.id;
      v_story.project_id := v_project.id;
    end if;
  end if;

  if v_story.id is null then
    select coalesce(nullif(trim(display_name), ''), nullif(trim(email), ''), 'NovelOS Author')
      into v_author_name
      from public.app_users
      where id = v_project.owner_user_id;
    v_author_name := coalesce(v_author_name, 'NovelOS Author');

    insert into public.stories (project_id, title, slug, author_name, summary, cover_url, is_public)
    values (v_project.id, trim(p_title), v_project.slug, v_author_name, trim(p_summary), trim(p_cover_url), false)
    returning * into v_story;
  end if;

  update public.chapters
  set status = 'archived', updated_at = now()
  where story_id = v_story.id and status = 'published';

  for v_chapter in select value from jsonb_array_elements(p_chapters)
  loop
    v_number := (v_chapter ->> 'number')::integer;
    v_title := nullif(trim(v_chapter ->> 'title'), '');
    v_content := nullif(v_chapter ->> 'content', '');
    v_excerpt := nullif(trim(v_chapter ->> 'excerpt'), '');
    if v_number is null or v_number <= 0 or v_title is null or v_content is null then raise exception 'PUBLIC_CHAPTER_INVALID'; end if;
    v_slug := v_story.slug || '-chuong-' || v_number::text;

    insert into public.chapters (story_id, chapter_number, title, slug, content, excerpt, status, access_type, price_credit, published_at, updated_at)
    values (v_story.id, v_number, v_title, v_slug, v_content, v_excerpt, 'published', 'free', 0, now(), now())
    on conflict (story_id, chapter_number) do update
    set title = excluded.title, slug = excluded.slug, content = excluded.content, excerpt = excluded.excerpt,
        status = 'published', published_at = coalesce(chapters.published_at, excluded.published_at), updated_at = excluded.updated_at;
    v_count := v_count + 1;
  end loop;

  update public.stories
  set title = trim(p_title), summary = trim(p_summary), cover_url = trim(p_cover_url), is_public = true,
      public_published_at = coalesce(public_published_at, now()), total_chapters = v_count, updated_at = now()
  where id = v_story.id;

  return jsonb_build_object('storyId', v_story.id, 'slug', v_story.slug, 'publishedChapterCount', v_count);
end;
$$;

revoke execute on function public.publish_story_snapshot(uuid, text, text, text, jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.publish_story_snapshot(uuid, text, text, text, jsonb) to service_role;
  end if;
end; $$;
