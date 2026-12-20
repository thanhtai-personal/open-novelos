-- P1.3 Adaptive Critic/Reviser: remove the three-rewrite quota without
-- weakening delegated AI approval, selected RAW/prose hash checks or review
-- snapshot provenance. Do not modify historical migrations 112 or 135.
-- Real legacy V0->V3 evidence remains valid; 0-2 rewrites need finalCritic.
create or replace function public.guard_delegated_ai_prose_review_snapshots()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document_type text;
  v_content_md text;
  v_review jsonb;
  v_versions jsonb;
  v_count integer;
  v_index integer;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.created_by_type <> 'GPT' then
    return new;
  end if;

  select d.document_type, v.content_md, v.content_json->'aiProseReview'
    into v_document_type, v_content_md, v_review
  from public.story_documents d
  join public.story_document_versions v on v.document_id = d.id
    and v.id = new.target_version_id
  where d.id = new.target_id and d.project_id = new.project_id;
  if not found or v_document_type <> 'CHAPTER' then return new; end if;

  v_versions := v_review->'proseVersions';
  if jsonb_typeof(v_review->'cycles') is distinct from 'array'
     or jsonb_typeof(v_versions) is distinct from 'array' then
    raise exception 'AI_CHAPTER_PROSE_SNAPSHOTS_INVALID';
  end if;
  v_count := jsonb_array_length(v_versions);
  if v_count < 1 or v_count <> jsonb_array_length(v_review->'cycles') + 1
     or v_versions->>(v_count - 1) is distinct from v_content_md then
    raise exception 'AI_CHAPTER_PROSE_SNAPSHOTS_INVALID';
  end if;
  -- New adaptive reviews with 0-2 rewrites require an actual final diagnosis.
  if jsonb_array_length(v_review->'cycles') < 3 and (
       jsonb_typeof(v_review->'finalCritic') is distinct from 'object'
       or v_review->'finalCritic'->>'mode' is distinct from 'DIAGNOSE'
       or jsonb_typeof(v_review->'finalCritic'->'pass') is distinct from 'boolean'
       or jsonb_typeof(v_review->'finalCritic'->'issues') is distinct from 'array'
     ) then
    raise exception 'AI_CHAPTER_PROSE_SNAPSHOTS_INVALID';
  end if;
  for v_index in 0..v_count - 1 loop
    if jsonb_typeof(v_versions->v_index) is distinct from 'string'
       or btrim(v_versions->>v_index) = ''
       or (v_index > 0 and v_versions->>v_index is not distinct from v_versions->>(v_index - 1)) then
      raise exception 'AI_CHAPTER_PROSE_SNAPSHOTS_INVALID';
    end if;
  end loop;
  return new;
end;
$$;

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
     or v_review->>'proseMd5' is distinct from md5(v_raw.content_md) then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  if jsonb_array_length(v_review->'cycles') < 3 and (
       jsonb_typeof(v_review->'finalCritic') is distinct from 'object'
       or v_review->'finalCritic'->>'mode' is distinct from 'DIAGNOSE'
       or jsonb_typeof(v_review->'finalCritic'->'pass') is distinct from 'boolean'
       or jsonb_typeof(v_review->'finalCritic'->'issues') is distinct from 'array'
     ) then
    raise exception 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID';
  end if;
  if v_review->'publicationReady' = 'true'::jsonb and
     jsonb_typeof(v_review->'finalCritic') = 'object' and (
       v_review->'finalCritic'->'pass' is distinct from 'true'::jsonb
       or jsonb_array_length(coalesce(v_review->'finalCritic'->'issues', '[]'::jsonb)) > 0
       or lower(coalesce(v_review->'finalCritic'->>'severity', '')) = 'critical'
     ) then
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

revoke execute on function public.guard_delegated_ai_prose_review_snapshots()
  from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_final_prose()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
