-- Search only CURRENT project-owned document/entity versions.
-- Previously selecting version candidates without joining their owners could let
-- other projects or obsolete revisions consume the bounded candidate window.
create or replace function public.novelos_mcp_search_story_candidate_ids(
  p_project_id uuid, p_search text, p_kind text, p_limit integer default 60
) returns uuid[]
language plpgsql stable security invoker
set search_path = public
as $$
declare
  v_terms text[];
  v_ids uuid[];
  v_max integer := least(greatest(coalesce(p_limit, 60), 1), 120);
begin
  select coalesce(array_agg(term), array[]::text[]) into v_terms
  from (
    select term
    from regexp_split_to_table(lower(coalesce(p_search,'')), '[[:space:][:punct:]]+') term
    where length(term) >= 2
    limit 8
  ) tokens;
  if cardinality(v_terms) = 0 then return array[]::uuid[]; end if;

  if p_kind = 'DOCUMENT' then
    select coalesce(array_agg(id order by rank, id), array[]::uuid[]) into v_ids
    from (
      select d.id,
        case when lower(d.title) = lower(p_search) or lower(d.slug) = lower(p_search)
          then 0 else 1 end as rank
      from public.story_documents d
      left join public.story_document_versions v
        on v.id = case when d.document_type = 'CHAPTER'
          then coalesce(d.current_approved_version_id, d.current_active_version_id)
          else d.current_active_version_id end
        and v.document_id = d.id
      where d.project_id = p_project_id
        and d.sync_deleted_at is null
        and d.document_type not like 'NOVEL_OS_DATA:%'
        and (d.current_active_version_id is not null or d.current_approved_version_id is not null)
        and exists (
          select 1 from unnest(v_terms) token
          where d.title ilike '%' || token || '%'
            or d.slug ilike '%' || token || '%'
            or d.metadata_json->>'sourcePath' ilike '%' || token || '%'
            or v.content_md ilike '%' || token || '%'
        )
      order by rank, d.id
      limit v_max
    ) matches;

  elsif p_kind = 'ENTITY' then
    select coalesce(array_agg(id order by rank, id), array[]::uuid[]) into v_ids
    from (
      select e.id,
        case when lower(e.canonical_name) = lower(p_search) or lower(e.slug) = lower(p_search)
          then 0 else 1 end as rank
      from public.story_entities e
      join public.story_entity_versions v
        on v.id = e.active_version_id and v.entity_id = e.id
      where e.project_id = p_project_id
        and e.sync_deleted_at is null
        and exists (
          select 1 from unnest(v_terms) token
          where e.canonical_name ilike '%' || token || '%'
            or e.slug ilike '%' || token || '%'
            or e.metadata_json->>'sourcePath' ilike '%' || token || '%'
            or v.content_md ilike '%' || token || '%'
        )
      order by rank, e.id
      limit v_max
    ) matches;
  else
    raise exception 'UNSUPPORTED_STORY_SEARCH_KIND';
  end if;

  return coalesce(v_ids, array[]::uuid[]);
end;
$$;

revoke all on function public.novelos_mcp_search_story_candidate_ids(uuid,text,text,integer)
  from public, anon, authenticated;
grant execute on function public.novelos_mcp_search_story_candidate_ids(uuid,text,text,integer)
  to service_role;
