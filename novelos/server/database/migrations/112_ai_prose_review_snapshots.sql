-- Keep delegated AI approval tied to the actual prose snapshots after RAW edits.
-- Direct author approval remains governed by the author's review decision.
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
  if v_count < 4 or v_count <> jsonb_array_length(v_review->'cycles') + 1
     or v_versions->>(v_count - 1) is distinct from v_content_md then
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

drop trigger if exists guard_delegated_ai_prose_review_snapshots on public.review_items;
create trigger guard_delegated_ai_prose_review_snapshots
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_prose_review_snapshots();

revoke execute on function public.guard_delegated_ai_prose_review_snapshots()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
