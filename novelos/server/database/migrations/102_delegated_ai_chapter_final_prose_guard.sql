-- Author edits create a new Raw after the AI's initial prose validation.
-- Recheck the final Raw when AI uses delegated approval. Direct author
-- approval remains an author decision and is not subject to this AI gate.
create or replace function public.guard_delegated_ai_chapter_final_prose()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_review jsonb;
  v_delta jsonb;
  v_cycle jsonb;
  v_index integer := 0;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.created_by_type <> 'GPT' then
    return new;
  end if;
  select * into v_document from public.story_documents
  where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then return new; end if;
  select * into v_raw from public.story_document_versions
  where id = new.target_version_id and document_id = v_document.id;
  if not found or v_raw.version_kind <> 'RAW' then
    raise exception 'CHAPTER_RAW_VERSION_REQUIRED';
  end if;
  if btrim(coalesce(v_raw.content_md, '')) = '' then
    raise exception 'AI_CHAPTER_FINAL_PROSE_INVALID';
  end if;

  v_delta := v_raw.content_json->'aiWorldDelta';
  if jsonb_typeof(v_delta) is distinct from 'object'
     or jsonb_typeof(v_delta->'summary') is distinct from 'string'
     or btrim(v_delta->>'summary') = '' then
    raise exception 'AI_CHAPTER_FINAL_WORLD_DELTA_INVALID';
  end if;
  v_review := v_raw.content_json->'aiProseReview';
  if jsonb_typeof(v_review) is distinct from 'object'
     or jsonb_typeof(v_review->'cycles') is distinct from 'array' then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  if jsonb_array_length(v_review->'cycles') < 3 then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  if v_review->>'proseMd5' is distinct from md5(v_raw.content_md) then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  for v_cycle in select value from jsonb_array_elements(v_review->'cycles')
  loop
    if jsonb_typeof(v_cycle) is distinct from 'object'
       or v_cycle->>'criticMode' is distinct from 'DIAGNOSE'
       or v_cycle->>'reviserMode' is distinct from 'REWRITE'
       or v_cycle->>'inputVersion' is distinct from 'V' || v_index::text
       or v_cycle->>'outputVersion' is distinct from 'V' || (v_index + 1)::text
       or v_cycle->'rewriteApplied' is distinct from 'true'::jsonb
       or jsonb_typeof(v_cycle->'diagnosisSummary') is distinct from 'string'
       or btrim(v_cycle->>'diagnosisSummary') = '' then
      raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
    end if;
    v_index := v_index + 1;
  end loop;
  if v_review->'publicationReady' = 'true'::jsonb then
    if jsonb_typeof(v_review->'criticalIssuesRemaining') = 'array'
       and jsonb_array_length(v_review->'criticalIssuesRemaining') > 0 then
      raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_final_prose on public.review_items;
create trigger guard_delegated_ai_chapter_final_prose
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_final_prose();

revoke execute on function public.guard_delegated_ai_chapter_final_prose()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
