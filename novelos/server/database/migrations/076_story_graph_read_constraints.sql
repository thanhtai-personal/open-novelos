-- Preserve context/temporal edge metadata for bounded server-side graph reads.
alter table public.story_graph_edges
  add column if not exists data_json jsonb not null default '{}'::jsonb;

-- Creation-time validation computes graph-required owners. Approval-time
-- validation binds that evidence to the same still-active graph snapshot.
create or replace function public.assert_outline_graph_evidence_current()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.story_document_versions%rowtype;
  v_coverage jsonb;
  v_evidence jsonb;
  v_active_snapshot_id uuid;
  v_owner_id text;
begin
  if old.status is not distinct from new.status
     or new.status <> 'APPROVED'
     or new.target_type <> 'DOCUMENT'
     or new.review_type <> 'OUTLINE_PROPOSAL'
     or new.target_version_id is null then
    return new;
  end if;

  select version_row.* into v_version
  from public.story_document_versions version_row
  where version_row.id = new.target_version_id
    and version_row.document_id = new.target_id;
  if not found then
    raise exception 'GRAPH_COVERAGE_INCOMPLETE';
  end if;

  v_coverage := v_version.content_json->'canonCoverage';
  v_evidence := v_coverage->'graphEvidence';
  -- Proposals created before graph-derived coverage are grandfathered; all new
  -- proposals are required by the application service to carry this evidence
  -- whenever the active graph resolves an anchor.
  if jsonb_typeof(v_evidence) is distinct from 'object' then
    return new;
  end if;

  select project_row.active_story_graph_snapshot_id into v_active_snapshot_id
  from public.projects project_row
  where project_row.id = new.project_id
  for share;

  if v_active_snapshot_id is null
     or v_evidence->>'snapshotId' is distinct from v_active_snapshot_id::text then
    raise exception 'GRAPH_COVERAGE_STALE';
  end if;
  if jsonb_typeof(v_evidence->'anchorNodeIds') is distinct from 'array'
     or jsonb_array_length(v_evidence->'anchorNodeIds') = 0
     or jsonb_typeof(v_evidence->'requiredOwnerIds') is distinct from 'array'
     or jsonb_typeof(v_coverage->'requiredOwnerIds') is distinct from 'array' then
    raise exception 'GRAPH_COVERAGE_INCOMPLETE';
  end if;

  for v_owner_id in
    select distinct owner.value
    from pg_catalog.jsonb_array_elements_text(v_evidence->'requiredOwnerIds') owner(value)
  loop
    if not (v_coverage->'requiredOwnerIds' @> pg_catalog.jsonb_build_array(v_owner_id)) then
      raise exception 'GRAPH_COVERAGE_INCOMPLETE';
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function public.assert_outline_graph_evidence_current()
  from public, anon, authenticated;

drop trigger if exists assert_outline_graph_evidence_before_approval
  on public.review_items;
create trigger assert_outline_graph_evidence_before_approval
before update of status on public.review_items
for each row execute function public.assert_outline_graph_evidence_current();
