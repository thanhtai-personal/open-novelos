-- Creative steps explicitly waived for an author-directed RAW must not become
-- delegated approval gates. The existing permission, current-RAW, ownership,
-- source freshness and version checks remain in place.
create or replace function public.ai_chapter_creative_step_skipped(
  p_project_id uuid, p_version_id uuid, p_step text
) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select v.content_json->'aiCreativeWorkflow'->>'mode' = 'AUTHOR_DIRECTED'
      and nullif(btrim(v.content_json->'aiCreativeWorkflow'->>'authorInstruction'), '') is not null
      and jsonb_typeof(v.content_json->'aiCreativeWorkflow'->'skippedSteps') = 'array'
      and v.content_json->'aiCreativeWorkflow'->'skippedSteps' ? p_step
    from public.story_document_versions v
    join public.story_documents d on d.id = v.document_id
    where d.project_id = p_project_id and d.document_type = 'CHAPTER'
      and v.id = p_version_id and v.version_kind = 'RAW'
  ), false);
$$;

-- These guards remain active for ordinary AI prose and for unwaived steps.
drop trigger if exists guard_delegated_ai_chapter_lineage on public.review_items;
create trigger guard_delegated_ai_chapter_lineage
before update of status on public.review_items
for each row when (not public.ai_chapter_creative_step_skipped(
  new.project_id, new.target_version_id, 'OUTLINE'))
execute function public.guard_delegated_ai_chapter_lineage();

drop trigger if exists guard_delegated_ai_prose_review_snapshots on public.review_items;
create trigger guard_delegated_ai_prose_review_snapshots
before update of status on public.review_items
for each row when (not public.ai_chapter_creative_step_skipped(
  new.project_id, new.target_version_id, 'CRITIC_REVISER'))
execute function public.guard_delegated_ai_prose_review_snapshots();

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

  if not public.ai_chapter_creative_step_skipped(new.project_id, v_raw.id, 'WORLD_DELTA') then
    v_delta := v_raw.content_json->'aiWorldDelta';
    if jsonb_typeof(v_delta) is distinct from 'object'
       or jsonb_typeof(v_delta->'summary') is distinct from 'string'
       or btrim(v_delta->>'summary') = '' then
      raise exception 'AI_CHAPTER_FINAL_WORLD_DELTA_INVALID';
    end if;
  end if;
  if public.ai_chapter_creative_step_skipped(new.project_id, v_raw.id, 'CRITIC_REVISER') then
    return new;
  end if;
  v_review := v_raw.content_json->'aiProseReview';
  if jsonb_typeof(v_review) is distinct from 'object'
     or jsonb_typeof(v_review->'cycles') is distinct from 'array'
     or jsonb_array_length(v_review->'cycles') < 3
     or v_review->>'proseMd5' is distinct from md5(v_raw.content_md) then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  for v_cycle in select value from jsonb_array_elements(v_review->'cycles') loop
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
  if v_review->'publicationReady' = 'true'::jsonb
     and jsonb_typeof(v_review->'criticalIssuesRemaining') = 'array'
     and jsonb_array_length(v_review->'criticalIssuesRemaining') > 0 then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  return new;
end;
$$;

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
  where document_row.id = new.target_id and document_row.project_id = new.project_id;
  if not found or v_document_type <> 'CHAPTER' then return new; end if;

  if not public.ai_chapter_creative_step_skipped(new.project_id, new.target_version_id, 'WORLD_DELTA') then
    v_delta := v_content->'aiWorldDelta';
    if jsonb_typeof(v_delta->'timelineEvents') is distinct from 'array'
       or jsonb_typeof(v_delta->'characters') is distinct from 'array'
       or jsonb_typeof(v_delta->'worldChanges') is distinct from 'array'
       or jsonb_typeof(v_delta->'threads') is distinct from 'array' then
      raise exception 'AI_CHAPTER_FINAL_WORLD_DELTA_INVALID';
    end if;
  end if;
  if not public.ai_chapter_creative_step_skipped(new.project_id, new.target_version_id, 'CRITIC_REVISER') then
    v_review := v_content->'aiProseReview';
    if jsonb_typeof(v_review->'criticalIssuesRemaining') is distinct from 'array'
       or jsonb_typeof(v_review->'publicationReady') is distinct from 'boolean' then
      raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.ai_chapter_creative_step_skipped(uuid, uuid, text)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ai_chapter_creative_step_skipped(uuid, uuid, text)
      to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
