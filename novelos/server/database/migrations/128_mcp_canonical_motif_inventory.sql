-- Query-time visibility before canonical dedupe is required for GLOBAL/AUTHOR/PROJECT motifs:
-- a static view would accidentally coalesce another project's rows.
create or replace function public.novelos_mcp_page_motifs(
  p_project_id uuid,
  p_owner_id uuid,
  p_page integer default 1,
  p_page_size integer default 20,
  p_statuses text[] default null,
  p_categories text[] default null,
  p_tags text[] default null,
  p_sort_by text default 'name',
  p_sort_order text default 'asc'
)
returns jsonb
language sql stable security invoker
set search_path = public
as $$
with visible as (
  select m.*,
    coalesce(
      upper(substring(m.source_key from '(MOTIF-[0-9]+)')),
      upper(substring(m.source_ref from '(MOTIF-[0-9]+)')),
      nullif(m.source_key, ''),
      m.id::text
    ) as canonical_key
  from public.story_motifs m
  where m.sync_deleted_at is null
    and (
      (m.project_id is null and m.owner_user_id is null)
      or (m.project_id is null and m.owner_user_id = p_owner_id)
      or m.project_id = p_project_id
    )
),
ranked as (
  select visible.*,
    row_number() over (
      partition by canonical_key
      order by case resource_scope when 'PROJECT' then 3 when 'AUTHOR' then 2 else 1 end desc,
        (source_key = canonical_key) desc nulls last,
        updated_at desc, id asc
    ) as canonical_rank,
    array_agg(id::text) over (partition by canonical_key) as resource_ids
  from visible
),
canonical as (
  select ranked.*, canonical_key as canonical_id,
    array_remove(resource_ids, id::text) as aliases
  from ranked where canonical_rank = 1
),
filtered as (
  select * from canonical
  where (p_statuses is null or array_length(p_statuses, 1) is null or status = any(p_statuses))
    and (p_categories is null or array_length(p_categories, 1) is null or category = any(p_categories))
    and (p_tags is null or array_length(p_tags, 1) is null or tags && p_tags)
),
scored as (
  select filtered.*,
    (
      select count(*)::integer from public.story_resource_usage usage
      where usage.project_id = p_project_id and usage.resource_type = 'MOTIF'
        and usage.resource_id::text = any(filtered.resource_ids)
    ) as aggregate_usage_count,
    (
      select max(coalesce(usage.reviewed_at, usage.approved_at, usage.created_at))
      from public.story_resource_usage usage
      where usage.project_id = p_project_id and usage.resource_type = 'MOTIF'
        and usage.resource_id::text = any(filtered.resource_ids)
    ) as aggregate_last_used_at
  from filtered
),
ordered as (
  select scored.*,
    row_number() over (
      order by
        case when p_sort_by = 'usageCount' and p_sort_order = 'asc'
          then aggregate_usage_count end asc,
        case when p_sort_by = 'usageCount' and p_sort_order = 'desc'
          then aggregate_usage_count end desc,
        case when p_sort_by = 'lastUsedAt' and p_sort_order = 'asc'
          then coalesce(aggregate_last_used_at, '-infinity'::timestamptz) end asc,
        case when p_sort_by = 'lastUsedAt' and p_sort_order = 'desc'
          then coalesce(aggregate_last_used_at, '-infinity'::timestamptz) end desc,
        case when p_sort_by = 'updatedAt' and p_sort_order = 'asc'
          then updated_at end asc,
        case when p_sort_by = 'updatedAt' and p_sort_order = 'desc'
          then updated_at end desc,
        case when p_sort_by = 'category' and p_sort_order = 'asc' then category end asc,
        case when p_sort_by = 'category' and p_sort_order = 'desc' then category end desc,
        case when p_sort_by = 'name' and p_sort_order = 'desc' then name end desc,
        case when p_sort_by not in ('name','category','updatedAt','usageCount','lastUsedAt')
          or (p_sort_by = 'name' and p_sort_order = 'asc') then name end asc,
        id asc
    ) as result_rank
  from scored
)
select jsonb_build_object(
  'rows', coalesce(
    (select jsonb_agg(to_jsonb(page_row) - 'result_rank' order by page_row.result_rank)
      from ordered page_row
      where page_row.result_rank > (greatest(p_page,1) - 1) * least(greatest(p_page_size,1),50)
        and page_row.result_rank <= greatest(p_page,1) * least(greatest(p_page_size,1),50)
    ), '[]'::jsonb),
  'total', (select count(*) from filtered)
);
$$;

revoke all on function public.novelos_mcp_page_motifs(uuid,uuid,integer,integer,text[],text[],text[],text,text)
  from public, anon, authenticated;
grant execute on function public.novelos_mcp_page_motifs(uuid,uuid,integer,integer,text[],text[],text[],text,text)
  to service_role;
