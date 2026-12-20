-- Follow-up to 102: author edits can alter the JSON evidence on a pending Raw.
-- Validate its shape when AI uses delegated approval, without changing 102 or
-- applying AI-only requirements to direct author approval.
create or replace function public.guard_delegated_ai_chapter_final_prose_shape()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document_type text;
  v_content jsonb;
  v_delta jsonb;
  v_review jsonb;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.created_by_type <> 'GPT' then
    return new;
  end if;

  select document_row.document_type, version_row.content_json
  into v_document_type, v_content
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.document_id = document_row.id
   and version_row.id = new.target_version_id
  where document_row.id = new.target_id
    and document_row.project_id = new.project_id;
  if not found or v_document_type <> 'CHAPTER' then return new; end if;

  v_delta := v_content->'aiWorldDelta';
  if jsonb_typeof(v_delta->'timelineEvents') is distinct from 'array'
     or jsonb_typeof(v_delta->'characters') is distinct from 'array'
     or jsonb_typeof(v_delta->'worldChanges') is distinct from 'array'
     or jsonb_typeof(v_delta->'threads') is distinct from 'array' then
    raise exception 'AI_CHAPTER_FINAL_WORLD_DELTA_INVALID';
  end if;

  v_review := v_content->'aiProseReview';
  if jsonb_typeof(v_review->'criticalIssuesRemaining') is distinct from 'array'
     or jsonb_typeof(v_review->'publicationReady') is distinct from 'boolean' then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_final_prose_shape on public.review_items;
create trigger guard_delegated_ai_chapter_final_prose_shape
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_final_prose_shape();

revoke execute on function public.guard_delegated_ai_chapter_final_prose_shape()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
