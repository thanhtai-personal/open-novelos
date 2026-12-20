-- Separate author approval from reader publication.
-- Story metadata publication no longer auto-publishes every approved chapter.

create or replace function public.publish_story_metadata(
  p_project_id uuid,
  p_title text,
  p_summary text,
  p_cover_url text,
  p_show_ai_generated_label boolean,
  p_ai_usage_percent integer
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
  v_count integer := 0;
begin
  if nullif(trim(p_title), '') is null then raise exception 'PUBLIC_STORY_TITLE_REQUIRED'; end if;
  if nullif(trim(p_summary), '') is null then raise exception 'PUBLIC_STORY_SUMMARY_REQUIRED'; end if;
  if nullif(trim(p_cover_url), '') is null then raise exception 'PUBLIC_STORY_COVER_REQUIRED'; end if;
  if p_ai_usage_percent is null or p_ai_usage_percent < 0 or p_ai_usage_percent > 100 then
    raise exception 'PUBLIC_STORY_AI_USAGE_PERCENT_INVALID';
  end if;

  select * into v_project from public.projects where id = p_project_id;
  if not found then raise exception 'PUBLIC_PROJECT_NOT_FOUND'; end if;

  select * into v_story from public.stories where project_id = p_project_id for update;
  if not found then
    select * into v_story from public.stories where slug = v_project.slug for update;
    if found then
      update public.stories set project_id = v_project.id, updated_at = now() where id = v_story.id;
      v_story.project_id := v_project.id;
    end if;
  end if;

  if v_story.id is null then
    select coalesce(nullif(trim(display_name), ''), nullif(trim(email), ''), 'NovelOS Author')
      into v_author_name
      from public.app_users
      where id = v_project.owner_user_id;
    v_author_name := coalesce(v_author_name, 'NovelOS Author');

    insert into public.stories (
      project_id, title, slug, author_name, summary, cover_url, is_public,
      show_ai_generated_label, ai_usage_percent, public_published_at
    )
    values (
      v_project.id, trim(p_title), v_project.slug, v_author_name, trim(p_summary),
      trim(p_cover_url), true, coalesce(p_show_ai_generated_label, false),
      p_ai_usage_percent, now()
    )
    returning * into v_story;
  else
    update public.stories
    set title = trim(p_title),
        summary = trim(p_summary),
        cover_url = trim(p_cover_url),
        is_public = true,
        show_ai_generated_label = coalesce(p_show_ai_generated_label, false),
        ai_usage_percent = p_ai_usage_percent,
        public_published_at = coalesce(public_published_at, now()),
        updated_at = now()
    where id = v_story.id
    returning * into v_story;
  end if;

  select count(*)::integer into v_count
  from public.chapters
  where story_id = v_story.id and status = 'published';

  update public.stories set total_chapters = v_count, updated_at = now() where id = v_story.id;

  return jsonb_build_object(
    'storyId', v_story.id,
    'slug', v_story.slug,
    'publishedChapterCount', v_count
  );
end;
$$;

create or replace function public.publish_story_chapters(
  p_project_id uuid,
  p_chapters jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story public.stories;
  v_chapter jsonb;
  v_number integer;
  v_title text;
  v_content text;
  v_excerpt text;
  v_slug text;
  v_published integer := 0;
  v_total integer := 0;
begin
  if p_chapters is null or jsonb_typeof(p_chapters) <> 'array' or jsonb_array_length(p_chapters) = 0 then
    raise exception 'PUBLIC_STORY_CHAPTERS_INVALID';
  end if;

  select * into v_story from public.stories where project_id = p_project_id for update;
  if not found or not v_story.is_public then raise exception 'PUBLIC_STORY_REQUIRED'; end if;

  for v_chapter in select value from jsonb_array_elements(p_chapters)
  loop
    v_number := (v_chapter ->> 'number')::integer;
    v_title := nullif(trim(v_chapter ->> 'title'), '');
    v_content := nullif(v_chapter ->> 'content', '');
    v_excerpt := nullif(trim(v_chapter ->> 'excerpt'), '');
    if v_number is null or v_number <= 0 or v_title is null or v_content is null then
      raise exception 'PUBLIC_CHAPTER_INVALID';
    end if;
    v_slug := v_story.slug || '-chuong-' || v_number::text;

    insert into public.chapters (
      story_id, chapter_number, title, slug, content, excerpt, status,
      access_type, price_credit, published_at, updated_at
    )
    values (
      v_story.id, v_number, v_title, v_slug, v_content, v_excerpt, 'published',
      'free', 0, now(), now()
    )
    on conflict (story_id, chapter_number) do update
    set title = excluded.title,
        slug = excluded.slug,
        content = excluded.content,
        excerpt = excluded.excerpt,
        status = 'published',
        published_at = coalesce(chapters.published_at, excluded.published_at),
        updated_at = excluded.updated_at;
    v_published := v_published + 1;
  end loop;

  select count(*)::integer into v_total
  from public.chapters
  where story_id = v_story.id and status = 'published';

  update public.stories set total_chapters = v_total, updated_at = now() where id = v_story.id;

  return jsonb_build_object('published', v_published, 'publishedChapterCount', v_total);
end;
$$;

create or replace function public.unpublish_story_chapter(
  p_project_id uuid,
  p_chapter_number integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story public.stories;
  v_total integer := 0;
begin
  select * into v_story from public.stories where project_id = p_project_id for update;
  if not found then raise exception 'PUBLIC_STORY_REQUIRED'; end if;

  update public.chapters
  set status = 'archived', updated_at = now()
  where story_id = v_story.id and chapter_number = p_chapter_number and status = 'published';

  select count(*)::integer into v_total
  from public.chapters
  where story_id = v_story.id and status = 'published';
  update public.stories set total_chapters = v_total, updated_at = now() where id = v_story.id;

  return jsonb_build_object('chapterNumber', p_chapter_number, 'publishedChapterCount', v_total);
end;
$$;

revoke execute on function public.publish_story_metadata(uuid, text, text, text, boolean, integer) from public, anon, authenticated;
revoke execute on function public.publish_story_chapters(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.unpublish_story_chapter(uuid, integer) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.publish_story_metadata(uuid, text, text, text, boolean, integer) to service_role;
    grant execute on function public.publish_story_chapters(uuid, jsonb) to service_role;
    grant execute on function public.unpublish_story_chapter(uuid, integer) to service_role;
  end if;
end;
$$;
