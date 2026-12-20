-- Creative incompleteness is recorded on the proposal as diagnostics. Keep
-- identity, review state, owner, version and structured-unit invariants hard.
-- Existing reviews, versions, and graph edges are not rewritten.

create or replace function public.assert_ai_outline_approval(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_active public.story_document_versions;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.status = 'APPROVED' then return; end if;
  if v_review.status <> 'PENDING_REVIEW' then raise exception 'INVALID_STATUS_TRANSITION'; end if;
  if v_review.target_type <> 'DOCUMENT' then return; end if;

  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id
    and sync_deleted_at is null for update;
  if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;
  if v_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then return; end if;
  if v_review.review_type <> 'OUTLINE_PROPOSAL' then
    raise exception 'AI_OUTLINE_REVIEW_TYPE_REQUIRED';
  end if;

  select * into v_version from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id for update;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  if v_version.version_kind <> 'PROPOSAL' or v_version.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_VERSION_KIND';
  end if;
  if coalesce(v_version.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'OUTLINE_LEVEL_SEMANTIC_MISMATCH';
  end if;
  if jsonb_typeof(v_version.content_json->'outlineUnits') is distinct from 'array'
    or jsonb_array_length(v_version.content_json->'outlineUnits') = 0 then
    raise exception 'OUTLINE_UNITS_REQUIRED';
  end if;
  if v_document.current_active_version_id is not null then
    select * into v_active from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id
      for update;
    if not found then raise exception 'ACTIVE_VERSION_NOT_FOUND'; end if;
    if coalesce(v_active.content_json->>'resolutionLevel', '')
      is distinct from v_version.content_json->>'resolutionLevel' then
      raise exception 'OUTLINE_LEVEL_REQUIRES_NEW_NODE';
    end if;
  end if;
end;
$$;

-- These checks concern craft, evidence completeness, or optional graph links.
-- The structural unit guard remains active for duplicate IDs, parent cycles,
-- malformed order, and other representation errors.
drop trigger if exists guard_ai_outline_approval on public.review_items;
drop trigger if exists guard_ai_outline_refinements_complete on public.review_items;
drop trigger if exists assert_outline_canon_coverage_before_approval on public.review_items;
drop trigger if exists assert_outline_graph_evidence_before_approval on public.review_items;

-- Capture every resolvable declared reference. A missing or stale target stays
-- in the outline JSON and appears in the graph audit; it cannot become an edge.
create or replace function public.assert_outline_graph_links_current()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_version public.story_document_versions;
  v_snapshot_id uuid;
  v_link public.outline_graph_links;
  v_owner_version_id uuid;
  v_owner_revision bigint;
  v_node_count integer;
  v_candidate_node_id text;
begin
  if old.status is not distinct from new.status or new.status <> 'APPROVED'
    or new.target_type <> 'DOCUMENT' or new.review_type <> 'OUTLINE_PROPOSAL'
    or new.target_version_id is null then return new; end if;
  select * into v_version from public.story_document_versions
  where id = new.target_version_id and document_id = new.target_id;
  if not found or v_version.content_json->>'outlineGraphLinksPolicyVersion' <> '1' then
    return new;
  end if;
  perform public.capture_outline_graph_links(new.id);
  select active_story_graph_snapshot_id into v_snapshot_id
  from public.projects where id = new.project_id for share;

  for v_link in select * from public.outline_graph_links
    where review_id = new.id and outline_version_id = new.target_version_id for update
  loop
    v_owner_version_id := null;
    v_owner_revision := null;
    if v_link.owner_id is not null and v_link.owner_type = 'DOCUMENT' then
      select current_active_version_id, sync_revision
        into v_owner_version_id, v_owner_revision
      from public.story_documents
      where id = v_link.owner_id and project_id = new.project_id
        and sync_deleted_at is null for share;
    elsif v_link.owner_id is not null and v_link.owner_type = 'ENTITY' then
      select active_version_id, sync_revision
        into v_owner_version_id, v_owner_revision
      from public.story_entities
      where id = v_link.owner_id and project_id = new.project_id
        and sync_deleted_at is null for share;
    end if;
    select count(*), min(node.node_id) into v_node_count, v_candidate_node_id
    from public.story_graph_nodes node
    where node.snapshot_id = v_snapshot_id
      and (node.node_id = v_link.effective_graph_node_id or (
        v_link.owner_source_path is not null
        and lower(trim(both '/' from replace(coalesce(
          node.provenance_json->>'sourceFile', node.data_json->>'sourceRef', ''
        ), chr(92), '/'))) = lower(trim(both '/' from replace(
          v_link.owner_source_path, chr(92), '/')))
      ))
      and (v_link.owner_id is null or (
        node.data_json->>'ownerId' = v_link.owner_id::text
        and node.data_json->>'ownerType' = v_link.owner_type
      ))
      and upper(node.status) not in ('ARCHIVED', 'DELETED', 'DEPRECATED',
        'INACTIVE', 'OBSOLETE', 'REJECTED', 'STALE', 'SUPERSEDED');
    if v_link.graph_snapshot_id is distinct from v_snapshot_id
      or v_node_count <> 1 or (v_link.owner_id is not null and
      (v_owner_version_id is distinct from v_link.owner_version_id
        or v_owner_revision is distinct from v_link.owner_revision)) then
      update public.outline_graph_links set verification = 'STALE',
        needs_review = true, updated_at = now() where id = v_link.id;
    elsif v_candidate_node_id <> v_link.effective_graph_node_id then
      update public.outline_graph_links set
        effective_graph_node_id = v_candidate_node_id,
        verification = 'OWNER_STABLE_GRAPH_REMAP', updated_at = now()
      where id = v_link.id;
    end if;
  end loop;
  return new;
end;
$$;

-- The wrapped RPCs still enforce their original session grant, reviewer,
-- expected base version, and review transition checks.
create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_story_review_with_mcp_session_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_oauth_client_id,
    p_chat_session_hash, p_expected_base_version_id
  );
end;
$$;

create or replace function public.approve_gpt_outline_proposal(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_credential_id uuid, p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

revoke execute on function public.assert_ai_outline_approval(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_outline_graph_links_current()
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_with_mcp_session(
  uuid, uuid, uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.approve_gpt_outline_proposal(
  uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.approve_story_review_with_mcp_session(
      uuid, uuid, uuid, text, text, uuid) to service_role;
    grant execute on function public.approve_gpt_outline_proposal(
      uuid, uuid, uuid, uuid, uuid) to service_role;
  end if;
end $$;

-- Migration 121 also projects explicit current-outline owner refs when a
-- normalized review link is absent. Exclude declarations the resolver marked
-- UNVERIFIED, while retaining the legacy projection for older valid refs.
do $unverified_outline_refs$
declare
  v_definition text;
  v_patched text;
begin
  select pg_catalog.pg_get_functiondef(
    'public.rebuild_story_graph_from_cloud(uuid,uuid)'::pg_catalog.regprocedure
  ) into v_definition;
  if v_definition is null or pg_catalog.strpos(v_definition,
    'Active approved outline references that are absent from normalized links.') = 0 then
    raise exception 'ACTIVE_OUTLINE_GRAPH_PROJECTION_NOT_FOUND';
  end if;
  if pg_catalog.strpos(v_definition, 'ref.value->>''resolutionState''') > 0 then return; end if;
  v_patched := pg_catalog.replace(v_definition,
    'where jsonb_typeof(ref.value) = ''object''',
    'where jsonb_typeof(ref.value) = ''object'' and ' ||
      'coalesce(ref.value->>''resolutionState'', '''') <> ''UNVERIFIED''');
  if v_patched = v_definition then
    raise exception 'ACTIVE_OUTLINE_GRAPH_REFERENCE_FILTER_NOT_FOUND';
  end if;
  execute v_patched;
end;
$unverified_outline_refs$;

notify pgrst, 'reload schema';
