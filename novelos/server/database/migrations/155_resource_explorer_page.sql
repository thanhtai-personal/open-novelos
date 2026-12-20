-- Page a mixed resource inventory after project/scope visibility and filters.
-- Only owner metadata is projected. Content and version bodies remain on the
-- exact record-detail endpoint. Style metadata is joined from migration 154;
-- facet counts are calculated from the same filtered candidate set as rows.
create extension if not exists unaccent with schema public;

create or replace function public.novelos_resource_explorer_page(
  p_project_id uuid,
  p_owner_id uuid,
  p_view text,
  p_page integer default 1,
  p_page_size integer default 20,
  p_query text default null,
  p_record_type text default null,
  p_category text default null,
  p_status text default null,
  p_tag text default null,
  p_format text default null,
  p_scope text default null,
  p_group text default 'none',
  p_sort text default 'default',
  p_selected_sync_id uuid default null
)
returns jsonb
language sql stable security invoker
-- Supabase may install extensions in `extensions` instead of `public`.
-- Keep trusted schemas ahead of the application schema for function lookup.
set search_path = pg_catalog, extensions, public
as $$
with visible_motifs as (
  select m.*,
    coalesce(
      upper(substring(m.source_key from '(MOTIF-[0-9]+)')),
      upper(substring(m.source_ref from '(MOTIF-[0-9]+)')),
      nullif(m.source_key, ''),
      m.id::text
    ) as canonical_key
  from public.story_motifs m
  where m.sync_deleted_at is null
    and (m.project_id = p_project_id
      or (m.project_id is null and m.owner_user_id = p_owner_id)
      or (m.project_id is null and m.owner_user_id is null))
    -- Scope is part of the candidate set. Apply it before canonical
    -- de-duplication so an AUTHOR filter can still reveal the author's
    -- canonical resource when a PROJECT copy has the same source key.
    and (p_scope is null or m.resource_scope = p_scope)
),
canonical_motifs as (
  select ranked.*
  from (
    select m.*,
      row_number() over (
        partition by m.canonical_key
        order by case m.resource_scope when 'PROJECT' then 3 when 'AUTHOR' then 2 else 1 end desc,
          (m.source_key = m.canonical_key) desc nulls last,
          m.updated_at desc, m.id asc
      ) as canonical_rank
    from visible_motifs m
  ) ranked
  where ranked.canonical_rank = 1
),
current_skills as (
  select ranked.*
  from (
    select s.*,
      row_number() over (partition by s.sync_id order by s.version desc, s.id asc) as skill_rank
    from public.story_skills s
    where s.project_id = p_project_id and s.sync_deleted_at is null and s.status = 'ACTIVE'
  ) ranked
  where ranked.skill_rank = 1
),
inventory as (
  select
    case when d.document_type like 'NOVEL_OS_DATA:%' then 'PROJECT_DATA' else 'DOCUMENT' end as record_type,
    d.sync_id, d.document_type as raw_subtype,
    case when d.document_type like 'NOVEL_OS_DATA:%'
      then substring(d.document_type from 15) else d.document_type end as subtype,
    coalesce(nullif(d.metadata_json->>'sourceLifecycle', ''),
      case
        when d.document_type = 'CHAPTER' then
          case
            when d.current_author_view_version_id is not null then 'ACTIVE'
            when d.current_public_version_id is not null then 'PUBLIC'
            when d.current_edit_version_id is not null then 'EDIT'
            when d.current_raw_version_id is not null then 'RAW'
            else 'LEGACY'
          end
        when d.document_type not like 'NOVEL_OS_DATA:%'
          and d.current_active_version_id is null
          and d.current_approved_version_id is not null then 'APPROVED'
        when d.document_type not like 'NOVEL_OS_DATA:%'
          and d.current_active_version_id is null
          and d.current_raw_version_id is not null then 'RAW'
        else 'ACTIVE'
      end) as status,
    coalesce(nullif(d.metadata_json->>'sourcePath', ''),
      (case
        when d.document_type = 'CHAPTER' then 'manuscript/drafts/'
        when d.document_type = 'STYLE_GUIDE' then 'writing-profile/'
        when d.document_type = 'TIMELINE' then 'timelines/'
        when d.document_type like '%OUTLINE%' then 'outlines/'
        else 'canon/'
      end) || case when lower(right(d.slug, 3)) = '.md' then d.slug else d.slug || '.md' end
    ) as source_ref,
    'PROJECT'::text as scope, d.title, coalesce(d.metadata_json->>'summary', '') as summary,
    case when jsonb_typeof(d.metadata_json->'tags') = 'array'
      then array(select jsonb_array_elements_text(d.metadata_json->'tags'))
      else array[]::text[] end as tags,
    d.updated_at,
    case when d.document_type = 'STYLE_GUIDE' then sm.scene_type end as scene_type,
    case when d.document_type = 'STYLE_GUIDE' then sm.facets end as style_facets,
    case when d.document_type = 'STYLE_GUIDE' then sm.use_when end as style_use_when,
    case when d.document_type = 'STYLE_GUIDE' then sm.search_text end as style_search_text,
    to_jsonb(d) || jsonb_build_object(
      'source_path', d.metadata_json->>'sourcePath',
      'source_lifecycle', d.metadata_json->>'sourceLifecycle',
      'scene_type', case when d.document_type = 'STYLE_GUIDE' then sm.scene_type end,
      'facets', case when d.document_type = 'STYLE_GUIDE' then sm.facets end,
      'use_when', case when d.document_type = 'STYLE_GUIDE' then sm.use_when end,
      'search_text', case when d.document_type = 'STYLE_GUIDE' then sm.search_text end
    ) as owner
  from public.story_documents d
  left join public.story_style_explorer_metadata sm on sm.document_id = d.id
  where d.project_id = p_project_id and d.sync_deleted_at is null
    and coalesce(d.current_active_version_id, d.current_approved_version_id,
      d.current_raw_version_id, d.current_edit_version_id,
      d.current_author_view_version_id, d.current_public_version_id) is not null

  union all
  select 'ENTITY', e.sync_id, e.entity_type, e.entity_type,
    coalesce(nullif(e.metadata_json->>'sourceLifecycle', ''), 'ACTIVE'),
    coalesce(nullif(e.metadata_json->>'sourcePath', ''),
      (case when e.entity_type in ('WORLD', 'LOCATION') then 'worlds/'
        else 'characters/' end)
      || case when lower(right(e.slug, 3)) = '.md' then e.slug else e.slug || '.md' end),
    'PROJECT', e.canonical_name, coalesce(e.metadata_json->>'summary', ''),
    case when jsonb_typeof(e.metadata_json->'tags') = 'array'
      then array(select jsonb_array_elements_text(e.metadata_json->'tags'))
      else array[]::text[] end,
    e.updated_at, null::text, null::text, null::text, null::text, to_jsonb(e) || jsonb_build_object(
      'source_path', e.metadata_json->>'sourcePath',
      'source_lifecycle', e.metadata_json->>'sourceLifecycle'
    )
  from public.story_entities e
  where e.project_id = p_project_id and e.sync_deleted_at is null
    and e.active_version_id is not null

  union all
  select 'IDEA', i.sync_id, 'IDEA', 'IDEA', i.status,
    coalesce(nullif(i.source_ref, ''), 'ideas/items/'
      || case when lower(right(coalesce(i.source_key, i.id::text), 3)) = '.md'
        then coalesce(i.source_key, i.id::text) else coalesce(i.source_key, i.id::text) || '.md' end),
    'PROJECT', i.title, i.summary, i.tags, i.updated_at,
    null::text, null::text, null::text, null::text,
    jsonb_build_object(
      'id', i.id, 'sync_id', i.sync_id, 'sync_revision', i.sync_revision,
      'source_key', i.source_key, 'title', i.title, 'summary', i.summary,
      'status', i.status, 'tags', i.tags, 'source_ref', i.source_ref,
      'updated_at', i.updated_at, 'metadata_json', i.metadata_json
    )
  from public.story_ideas i
  where i.project_id = p_project_id and i.sync_deleted_at is null

  union all
  select 'MOTIF', m.sync_id, m.category, m.category, m.status,
    coalesce(nullif(m.source_ref, ''), 'motifs/'
      || case when lower(right(coalesce(m.source_key, m.id::text), 3)) = '.md'
        then coalesce(m.source_key, m.id::text) else coalesce(m.source_key, m.id::text) || '.md' end),
    m.resource_scope, m.name, m.summary, m.tags, m.updated_at,
    null::text, null::text, null::text, null::text,
    jsonb_build_object(
      'id', m.id, 'project_id', m.project_id, 'sync_id', m.sync_id,
      'sync_revision', m.sync_revision, 'source_key', m.source_key,
      'name', m.name, 'summary', m.summary, 'category', m.category,
      'status', m.status, 'tags', m.tags,
      'applicable_contexts', m.applicable_contexts,
      'source_ref', m.source_ref, 'resource_scope', m.resource_scope,
      'updated_at', m.updated_at
    )
  from canonical_motifs m

  union all
  select 'SKILL', s.sync_id, s.category, s.category, s.status,
    coalesce(nullif(s.source_ref, ''), 'skills/' || s.slug || '/SKILL.md'),
    'PROJECT', s.name, s.description, s.tags, s.updated_at,
    null::text, null::text, null::text, null::text,
    jsonb_build_object(
      'id', s.id, 'project_id', s.project_id, 'sync_id', s.sync_id,
      'sync_revision', s.sync_revision, 'slug', s.slug, 'name', s.name,
      'description', s.description, 'category', s.category,
      'status', s.status, 'version', s.version, 'tags', s.tags,
      'source_ref', s.source_ref, 'resource_scope', s.resource_scope,
      'updated_at', s.updated_at
    )
  from current_skills s
),
filtered as (
  select inventory.*
  from inventory
  where (
    p_view = 'source'
    or (p_view = 'style' and record_type = 'DOCUMENT' and subtype = 'STYLE_GUIDE')
    or (p_view = 'worldHistory'
      and (subtype in ('WORLD', 'LOCATION') or lower(source_ref) like 'worlds/%'))
    or (p_view = 'library' and record_type in ('IDEA', 'MOTIF'))
    or (p_view = 'referencePicker'
      and record_type <> 'PROJECT_DATA' and subtype <> 'CHAPTER')
  )
    and replace(source_ref, '\', '/') !~* '^manuscript/(raw|drafts|ready)/(.*/)?readme\.md$'
    and replace(source_ref, '\', '/') !~* '^canon/06-danh-sach-chuong/(.*/)?readme\.md$'
    and (p_record_type is null or record_type = p_record_type)
    and (p_category is null or
      (p_view = 'style' and p_category = '__unclassified__' and nullif(scene_type, '') is null)
      or (p_view = 'style' and scene_type = p_category)
      or (p_category = '__unclassified__' and nullif(subtype, '') is null)
      or subtype = p_category)
    and (p_status is null or status = p_status
      or (p_status = '__unclassified__' and nullif(status, '') is null))
    and (p_tag is null or p_tag = any(tags))
    and (p_scope is null or scope = p_scope)
    and (p_format is null or lower(coalesce(substring(source_ref from '\.([^.]+)$'), '')) = lower(p_format))
    and (p_query is null or p_query = '' or
      strpos(unaccent(lower(concat_ws(' ', title, source_ref, subtype,
        summary, scene_type, style_facets, style_use_when, style_search_text,
        array_to_string(tags, ' '), sync_id::text))),
        unaccent(lower(p_query))) > 0)
),
numbered as (
  select filtered.*,
    row_number() over (
      order by
        case p_group
          when 'type' then record_type
          when 'category' then coalesce(nullif(case when nullif(scene_type, '') is not null then scene_type else subtype end, ''), 'zz_unclassified')
          when 'status' then status
          else null end asc nulls last,
        case when p_sort = 'title-asc' then lower(title) end asc,
        case when p_sort = 'title-desc' then lower(title) end desc,
        case when p_sort = 'updated-desc' then updated_at end desc nulls last,
        record_type asc, sync_id asc
    ) as result_rank
  from filtered
),
facet_counts as (
  select jsonb_build_object(
    'type', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.record_type, 'count', f.item_count)
        order by f.record_type)
      from (
        select record_type, count(*) as item_count
        from filtered
        group by record_type
      ) f
    ), '[]'::jsonb),
    'category', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.category, 'count', f.item_count)
        order by f.category)
      from (
        select coalesce(nullif(subtype, ''), '__unclassified__') as category,
          count(*) as item_count
        from filtered
        group by coalesce(nullif(subtype, ''), '__unclassified__')
      ) f
    ), '[]'::jsonb),
    'sceneType', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.scene_type, 'count', f.item_count)
        order by f.scene_type)
      from (
        select coalesce(nullif(scene_type, ''), '__unclassified__') as scene_type,
          count(*) as item_count
        from filtered
        where record_type = 'DOCUMENT' and subtype = 'STYLE_GUIDE'
        group by coalesce(nullif(scene_type, ''), '__unclassified__')
      ) f
    ), '[]'::jsonb),
    'status', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.status, 'count', f.item_count)
        order by f.status)
      from (
        select coalesce(nullif(status, ''), '__unclassified__') as status,
          count(*) as item_count
        from filtered
        group by coalesce(nullif(status, ''), '__unclassified__')
      ) f
    ), '[]'::jsonb),
    'tag', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.tag, 'count', f.item_count)
        order by f.tag)
      from (
        select tag_value.tag, count(*) as item_count
        from filtered cross join lateral unnest(filtered.tags) as tag_value(tag)
        where nullif(tag_value.tag, '') is not null
        group by tag_value.tag
      ) f
    ), '[]'::jsonb),
    'format', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.format, 'count', f.item_count)
        order by f.format)
      from (
        select lower(coalesce(substring(source_ref from '\.([^.]+)$'), '')) as format,
          count(*) as item_count
        from filtered
        where nullif(lower(coalesce(substring(source_ref from '\.([^.]+)$'), '')), '') is not null
        group by lower(coalesce(substring(source_ref from '\.([^.]+)$'), ''))
      ) f
    ), '[]'::jsonb),
    'scope', coalesce((
      select jsonb_agg(jsonb_build_object('value', f.scope, 'count', f.item_count)
        order by f.scope)
      from (
        select scope, count(*) as item_count
        from filtered
        group by scope
      ) f
    ), '[]'::jsonb)
  ) as data
)
select jsonb_build_object(
  'rows', coalesce((
    select jsonb_agg(n.owner || jsonb_build_object('record_type', n.record_type)
      order by n.result_rank)
    from numbered n
    where n.result_rank > (greatest(p_page, 1)::bigint - 1) * least(greatest(p_page_size, 1), 50)
      and n.result_rank <= greatest(p_page, 1)::bigint * least(greatest(p_page_size, 1), 50)
  ), '[]'::jsonb),
  'total', (select count(*) from filtered),
  'selectedPage', (select (n.result_rank - 1) / least(greatest(p_page_size, 1), 50) + 1
    from numbered n where n.sync_id = p_selected_sync_id limit 1),
  'facetCounts', (select data from facet_counts)
);
$$;

revoke all on function public.novelos_resource_explorer_page(
  uuid,uuid,text,integer,integer,text,text,text,text,text,text,text,text,text,uuid
) from public, anon, authenticated;
grant execute on function public.novelos_resource_explorer_page(
  uuid,uuid,text,integer,integer,text,text,text,text,text,text,text,text,text,uuid
) to service_role;
