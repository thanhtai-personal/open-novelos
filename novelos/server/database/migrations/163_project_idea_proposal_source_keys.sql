-- Ensure API-created project ideas have unique source keys.
--
-- story_ideas has UNIQUE NULLS NOT DISTINCT (project_id, source_key), but the
-- original proposal RPC omitted source_key. That made the first keyless idea
-- succeed and subsequent keyless ideas in the same project conflict. Keep the
-- existing constraint and give each API-created proposal its own unique row key.
--
-- CREATE OR REPLACE preserves the function's existing owner and grants.

create or replace function public.create_story_idea_proposal(
  p_project_id uuid,
  p_title text,
  p_summary text,
  p_content_md text,
  p_priority text,
  p_tags text[],
  p_created_by_id text,
  p_origin text default 'GPT'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idea story_ideas;
  v_review review_items;
begin
  insert into story_ideas (
    project_id,
    source_key,
    title,
    summary,
    content_md,
    status,
    priority,
    tags,
    origin,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    'idea-proposal:' || gen_random_uuid()::text,
    p_title,
    coalesce(p_summary, ''),
    coalesce(p_content_md, ''),
    'INBOX',
    coalesce(p_priority, 'MEDIUM'),
    coalesce(p_tags, '{}'::text[]),
    p_origin,
    'GPT',
    p_created_by_id
  )
  returning * into v_idea;

  insert into review_items (
    project_id,
    target_type,
    target_id,
    review_type,
    status,
    title,
    summary,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    'IDEA',
    v_idea.id,
    'IDEA',
    'PENDING_REVIEW',
    p_title,
    p_summary,
    'GPT',
    p_created_by_id
  )
  returning * into v_review;

  return jsonb_build_object(
    'ideaId', v_idea.id,
    'reviewId', v_review.id,
    'status', 'PENDING_REVIEW'
  );
end;
$$;
