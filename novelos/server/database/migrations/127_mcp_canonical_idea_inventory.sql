-- Deterministic SQL-side canonical dedupe for author-owned ideas before pagination.
-- Service-role backend is the only reader; never expose this inventory directly.
create or replace view public.novelos_mcp_canonical_ideas
with (security_invoker = true) as
with keyed as (
  select
    idea.*,
    coalesce(
      nullif(idea.metadata_json->>'canonicalId', ''),
      upper(substring(idea.source_key from '(IDEA-[0-9]+)')),
      upper(substring(idea.source_ref from '(IDEA-[0-9]+)')),
      nullif(idea.source_key, ''),
      idea.id::text
    ) as canonical_key,
    coalesce(idea.metadata_json->>'sourceStatus', idea.status) as author_status,
    idea.metadata_json->>'type' as resource_type
  from public.story_ideas idea
  where idea.sync_deleted_at is null
),
ranked as (
  select keyed.*,
    row_number() over (
      partition by project_id, canonical_key
      order by case when source_key = canonical_key then 1 else 0 end desc,
               updated_at desc, id asc
    ) as canonical_rank,
    array_agg(id::text) over (
      partition by project_id, canonical_key
    ) as resource_ids
  from keyed
)
select ranked.*,
  canonical_key as canonical_id,
  array_remove(resource_ids, id::text) as aliases,
  (
    select count(*)::integer from public.story_resource_usage usage
    where usage.project_id = ranked.project_id
      and usage.resource_type = 'IDEA'
      and usage.resource_id::text = any(ranked.resource_ids)
  ) as aggregate_usage_count,
  (
    select max(coalesce(usage.reviewed_at, usage.approved_at, usage.created_at))
    from public.story_resource_usage usage
    where usage.project_id = ranked.project_id
      and usage.resource_type = 'IDEA'
      and usage.resource_id::text = any(ranked.resource_ids)
  ) as aggregate_last_used_at
from ranked where canonical_rank = 1;

revoke all on public.novelos_mcp_canonical_ideas from public, anon, authenticated;
grant select on public.novelos_mcp_canonical_ideas to service_role;
