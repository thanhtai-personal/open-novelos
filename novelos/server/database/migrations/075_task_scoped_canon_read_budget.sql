-- Replace the all-routing-files counter with a task-scoped evidence budget.
-- One deterministic routing anchor is required; exact owners used by the current batch remain fail-closed.
-- Revalidate the outline's canon read set in the approval transaction. The
-- proposal may be correct when created but stale if any routed/required owner
-- changes while it waits for author review.
create or replace function public.assert_outline_canon_coverage_current()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.story_document_versions%rowtype;
  v_coverage jsonb;
  v_route jsonb;
  v_route_row record;
  v_route_count integer := 0;
  v_expected_route_version_id text;
  v_expected_route_revision bigint;
  v_route_owner_revision bigint;
  v_owner_id text;
  v_snapshot jsonb;
  v_snapshot_owner_revision bigint;
  v_owner_found boolean;
  v_owner_version_id text;
  v_owner_revision bigint;
  v_event_owner_id text;
  v_event_verification jsonb;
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
    raise exception 'CANON_COVERAGE_INCOMPLETE';
  end if;

  v_coverage := v_version.content_json->'canonCoverage';
  if jsonb_typeof(v_coverage) is distinct from 'object'
     or v_coverage->'routingRead' is distinct from 'true'::jsonb
     or v_coverage->'coverageComplete' is distinct from 'true'::jsonb
     or jsonb_typeof(v_coverage->'routingSources') is distinct from 'array'
     or jsonb_typeof(v_coverage->'requiredOwnerIds') is distinct from 'array'
     or jsonb_typeof(v_coverage->'retrievedOwnerIds') is distinct from 'array'
     or jsonb_typeof(v_coverage->'missingOwnerIds') is distinct from 'array'
     or jsonb_typeof(v_coverage->'ownerSnapshots') is distinct from 'array' then
    raise exception 'CANON_COVERAGE_INCOMPLETE';
  end if;
  if jsonb_array_length(v_coverage->'missingOwnerIds') <> 0 then
    raise exception 'CANON_COVERAGE_INCOMPLETE';
  end if;

  -- Lock the deterministic routing anchor so an edit cannot race the snapshot check.
  for v_route_row in
    select document_row.id,
      lower(trim(both '/' from replace(coalesce(document_row.metadata_json->>'sourcePath', ''), pg_catalog.chr(92), '/'))) as source_path,
      document_row.current_active_version_id,
      document_row.sync_revision
    from public.story_documents document_row
    join public.story_document_versions active_version
      on active_version.id = document_row.current_active_version_id
      and active_version.document_id = document_row.id
    where document_row.project_id = new.project_id
      and document_row.sync_deleted_at is null
      and (
        document_row.metadata_json->'canonRouting' = 'true'::jsonb
        or document_row.metadata_json->'isCanonRouting' = 'true'::jsonb
        or lower(trim(both '/' from replace(coalesce(document_row.metadata_json->>'sourcePath', ''), pg_catalog.chr(92), '/'))) in (
          'canon/readme.md', 'index_tra_cuu_source.md', 'canon/index_tra_cuu_source.md', 'canon/05-dan-y/readme.md'
        )
      )
      and upper(active_version.status) not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
      and upper(coalesce(document_row.metadata_json->>'workflowStatus', document_row.metadata_json->>'artifactStatus', document_row.metadata_json->>'status', '')) not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
      and upper(coalesce(document_row.metadata_json->>'sourceLifecycle', document_row.metadata_json->>'lifecycleStatus', '')) not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
      and upper(coalesce(document_row.metadata_json->>'sourceAuthority', '')) not in ('ARCHIVE', 'REFERENCE')
      and upper(coalesce(document_row.metadata_json->>'artifactRole', document_row.metadata_json->>'role', document_row.metadata_json->>'sourceKind', '')) not in ('BUG', 'TEST', 'BASE')
      and coalesce(document_row.metadata_json->'stale', 'false'::jsonb) <> 'true'::jsonb
      and coalesce(document_row.metadata_json->'deprecated', 'false'::jsonb) <> 'true'::jsonb
      and coalesce(document_row.metadata_json->'superseded', 'false'::jsonb) <> 'true'::jsonb
      and lower(coalesce(active_version.content_md, '')) !~ '(status|trang thai|trạng thái)( canon)?[[:space:]]*:[[:space:]]*(deprecated|archived|non-current|retired|superseded|obsolete|rejected)([^[:alpha:]]|$)'
    order by
      case when document_row.metadata_json->'primaryCanonRouting' = 'true'::jsonb then 10000 else 0 end desc,
      case lower(trim(both '/' from replace(coalesce(document_row.metadata_json->>'sourcePath', ''), pg_catalog.chr(92), '/')))
        when 'canon/index_tra_cuu_source.md' then 300
        when 'index_tra_cuu_source.md' then 300
        when 'canon/readme.md' then 200
        when 'canon/05-dan-y/readme.md' then 100
        else 0
      end desc,
      lower(trim(both '/' from replace(coalesce(document_row.metadata_json->>'sourcePath', ''), pg_catalog.chr(92), '/'))),
      document_row.id
    limit 1
    for share of document_row skip locked
  loop
    v_route_count := v_route_count + 1;
    select route_row.value into v_route
    from pg_catalog.jsonb_array_elements(v_coverage->'routingSources') as route_row(value)
    where route_row.value->>'id' = v_route_row.id::text
      and lower(trim(both '/' from replace(coalesce(route_row.value->>'sourcePath', ''), pg_catalog.chr(92), '/'))) = v_route_row.source_path
    limit 1;
    if v_route_row.id = new.target_id then
      v_expected_route_version_id := v_version.base_version_id::text;
      v_expected_route_revision := v_version.base_owner_revision;
    else
      v_expected_route_version_id := v_route_row.current_active_version_id::text;
      v_expected_route_revision := v_route_row.sync_revision;
    end if;

    if v_route is not null and v_route->>'baseOwnerRevision' ~ '^[0-9]+$' then
      v_route_owner_revision := (v_route->>'baseOwnerRevision')::bigint;
    else
      v_route_owner_revision := null;
    end if;
    if v_route is null
       or v_route->>'baseVersionId' is distinct from v_expected_route_version_id
       or v_route_owner_revision is distinct from v_expected_route_revision then
      raise exception 'CANON_COVERAGE_STALE';
    end if;
    v_route := null;
  end loop;
  if v_route_count = 0 then
    raise exception 'CANON_ROUTING_SOURCE_NOT_FOUND';
  end if;
  -- Every declared required owner must be reported as retrieved and have an
  -- exact read snapshot that still matches the live active owner.
  for v_owner_id in
    select distinct owner_row.value
    from pg_catalog.jsonb_array_elements_text(v_coverage->'requiredOwnerIds') as owner_row(value)
    order by owner_row.value
  loop
    if not (v_coverage->'retrievedOwnerIds' @> pg_catalog.jsonb_build_array(v_owner_id)) then
      raise exception 'CANON_COVERAGE_INCOMPLETE';
    end if;
    select snapshot_row.value into v_snapshot
    from pg_catalog.jsonb_array_elements(v_coverage->'ownerSnapshots') as snapshot_row(value)
    where snapshot_row.value->>'ownerId' = v_owner_id
    limit 1;
    if v_snapshot is null then
      raise exception 'CANON_COVERAGE_INCOMPLETE';
    end if;

    -- Approval itself may replace the active contents of the target outline
    -- before this BEFORE-review-status trigger runs. Its own base pointer and
    -- owner revision were already locked/validated by approve_story_review.
    if v_snapshot->>'baseOwnerRevision' ~ '^[0-9]+$' then
      v_snapshot_owner_revision := (v_snapshot->>'baseOwnerRevision')::bigint;
    else
      v_snapshot_owner_revision := null;
    end if;
    if v_owner_id = new.target_id::text then
      if v_snapshot->>'baseVersionId' is distinct from v_version.base_version_id::text
         or v_snapshot_owner_revision is distinct from v_version.base_owner_revision then
        raise exception 'CANON_COVERAGE_STALE';
      end if;
      v_snapshot := null;
      continue;
    end if;

    v_owner_found := false;
    select document_row.current_active_version_id::text, document_row.sync_revision
      into v_owner_version_id, v_owner_revision
    from public.story_documents document_row
    where document_row.id::text = v_owner_id
      and document_row.project_id = new.project_id
      and document_row.sync_deleted_at is null
    for share skip locked;
    if found then
      v_owner_found := true;
    else
      select entity_row.active_version_id::text, entity_row.sync_revision
        into v_owner_version_id, v_owner_revision
      from public.story_entities entity_row
      where entity_row.id::text = v_owner_id
        and entity_row.project_id = new.project_id
        and entity_row.sync_deleted_at is null
      for share skip locked;
      v_owner_found := found;
    end if;
    if not v_owner_found then
      raise exception 'CANON_COVERAGE_STALE';
    end if;
    if v_snapshot->>'baseVersionId' is distinct from v_owner_version_id
       or v_snapshot_owner_revision is distinct from v_owner_revision then
      raise exception 'CANON_COVERAGE_STALE';
    end if;
    v_snapshot := null;
  end loop;

  -- Major-event verification is only meaningful while its exact owner remains
  -- in the required, retrieved, and snapshot sets.
  for v_event_verification in
    select item.value
    from (
      select v_version.content_json->'majorEventVerification' as value
      union all
      select value from pg_catalog.jsonb_array_elements(
        case when jsonb_typeof(v_version.content_json->'majorEventVerifications') = 'array'
          then v_version.content_json->'majorEventVerifications'
          else '[]'::jsonb end
      ) as verification_row(value)
    ) as item
    where jsonb_typeof(item.value) = 'object'
      and item.value->'verified' = 'true'::jsonb
  loop
    v_event_owner_id := coalesce(
      v_event_verification->>'ownerId',
      v_event_verification->>'ownerDocumentId',
      v_event_verification->>'ownerEntityId'
    );
    if v_event_owner_id is null
       or not (v_coverage->'requiredOwnerIds' @> pg_catalog.jsonb_build_array(v_event_owner_id)) then
      raise exception 'CANON_COVERAGE_INCOMPLETE';
    end if;
  end loop;

  return new;
end;
$$;

revoke execute on function public.assert_outline_canon_coverage_current()
  from public, anon, authenticated;

drop trigger if exists assert_outline_canon_coverage_before_approval
  on public.review_items;
create trigger assert_outline_canon_coverage_before_approval
before update of status on public.review_items
for each row execute function public.assert_outline_canon_coverage_current();


