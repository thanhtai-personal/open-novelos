-- Normalize AI outline-to-story links so approval, retrieval, and graph
-- refactors do not depend on paths embedded only in Markdown.
create table if not exists public.outline_graph_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  review_id uuid not null references public.review_items(id) on delete cascade,
  outline_document_id uuid not null references public.story_documents(id) on delete cascade,
  outline_version_id uuid not null references public.story_document_versions(id) on delete cascade,
  outline_stable_id text not null,
  relation_type text not null,
  graph_snapshot_id uuid not null references public.story_graph_snapshots(id) on delete restrict,
  original_graph_node_id text not null,
  effective_graph_node_id text not null,
  target_kind text not null,
  owner_type text check (owner_type in ('DOCUMENT', 'ENTITY')),
  owner_id uuid,
  owner_source_path text,
  owner_version_id uuid,
  owner_revision bigint,
  verification text not null default 'DIRECT'
    check (verification in ('DIRECT', 'OWNER_STABLE_GRAPH_REMAP', 'STALE')),
  status text not null check (status in (
    'PENDING_REVIEW', 'APPROVED', 'STALE', 'REJECTED', 'SUPERSEDED'
  )),
  needs_review boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((owner_id is null) = (owner_type is null)),
  unique (review_id, outline_version_id, outline_stable_id, relation_type, original_graph_node_id)
);

create index if not exists idx_outline_graph_links_version
  on public.outline_graph_links(outline_version_id, status);
create index if not exists idx_outline_graph_links_owner
  on public.outline_graph_links(project_id, owner_id, status);

create or replace function public.create_story_motif_proposal(
  p_project_id uuid,
  p_source_key text,
  p_source_ref text,
  p_name text,
  p_summary text,
  p_description_md text,
  p_category text,
  p_tags text[],
  p_applicable_contexts text[],
  p_avoid_contexts text[],
  p_created_by_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.story_motifs%rowtype;
  v_motif public.story_motifs%rowtype;
  v_review public.review_items%rowtype;
begin
  select * into v_existing
  from public.story_motifs
  where project_id = p_project_id
    and sync_deleted_at is null
    and (
      source_key = nullif(pg_catalog.btrim(p_source_key), '')
      or pg_catalog.lower(name) = pg_catalog.lower(pg_catalog.btrim(p_name))
    )
  order by updated_at desc
  limit 1;
  if found and (
    v_existing.status <> 'DRAFT'
    or exists (
      select 1 from public.review_items review
      where review.project_id = p_project_id
        and review.target_type = 'MOTIF'
        and review.target_id = v_existing.id
        and review.status = 'PENDING_REVIEW'
    )
  ) then
    raise exception 'MOTIF_REUSE_REQUIRED:%', v_existing.id;
  end if;

  if v_existing.id is not null then
    update public.story_motifs set
      source_key = nullif(pg_catalog.btrim(p_source_key), ''),
      name = pg_catalog.btrim(p_name),
      summary = coalesce(p_summary, ''),
      description_md = coalesce(p_description_md, ''),
      category = coalesce(nullif(pg_catalog.btrim(p_category), ''), 'GENERAL'),
      tags = coalesce(p_tags, '{}'::text[]),
      applicable_contexts = coalesce(p_applicable_contexts, '{}'::text[]),
      avoid_contexts = coalesce(p_avoid_contexts, '{}'::text[]),
      source_ref = nullif(pg_catalog.btrim(p_source_ref), ''),
      sync_deleted_at = null
    where id = v_existing.id
    returning * into v_motif;
  else
    insert into public.story_motifs (
      project_id, source_key, name, summary, description_md, category, status,
      tags, applicable_contexts, avoid_contexts, source_ref
    ) values (
      p_project_id, nullif(pg_catalog.btrim(p_source_key), ''), pg_catalog.btrim(p_name),
      coalesce(p_summary, ''), coalesce(p_description_md, ''),
      coalesce(nullif(pg_catalog.btrim(p_category), ''), 'GENERAL'), 'DRAFT',
      coalesce(p_tags, '{}'::text[]), coalesce(p_applicable_contexts, '{}'::text[]),
      coalesce(p_avoid_contexts, '{}'::text[]), nullif(pg_catalog.btrim(p_source_ref), '')
    ) returning * into v_motif;
  end if;

  insert into public.review_items (
    project_id, target_type, target_id, review_type, status, title, summary,
    created_by_type, created_by_id
  ) values (
    p_project_id, 'MOTIF', v_motif.id, 'MOTIF_PROPOSAL', 'PENDING_REVIEW',
    v_motif.name, v_motif.summary, 'GPT', p_created_by_id
  ) returning * into v_review;

  return pg_catalog.jsonb_build_object(
    'motifId', v_motif.id,
    'reviewId', v_review.id,
    'status', 'PENDING_REVIEW',
    'sourceRef', v_motif.source_ref
  );
end;
$$;

create or replace function public.capture_outline_graph_links(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
  v_version public.story_document_versions%rowtype;
  v_unit jsonb;
  v_reference jsonb;
  v_stable_id text;
  v_node_id text;
  v_snapshot_id uuid;
  v_owner_id uuid;
  v_owner_version_id uuid;
  v_owner_revision bigint;
begin
  select * into v_review from public.review_items where id = p_review_id;
  if not found or v_review.target_type <> 'DOCUMENT'
     or v_review.review_type <> 'OUTLINE_PROPOSAL'
     or v_review.target_version_id is null then
    return;
  end if;
  select * into v_version
  from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_review.target_id;
  if not found or jsonb_typeof(v_version.content_json->'outlineUnits') is distinct from 'array' then
    return;
  end if;

  delete from public.outline_graph_links
  where review_id = p_review_id and outline_version_id = v_review.target_version_id;

  for v_unit in
    select value from pg_catalog.jsonb_array_elements(v_version.content_json->'outlineUnits')
  loop
    v_stable_id := nullif(pg_catalog.btrim(v_unit->>'stableId'), '');
    if v_stable_id is null or jsonb_typeof(v_unit->'references') is distinct from 'array'
       or pg_catalog.jsonb_array_length(v_unit->'references') = 0 then
      continue;
    end if;
    for v_reference in
      select value from pg_catalog.jsonb_array_elements(v_unit->'references')
    loop
      v_node_id := nullif(pg_catalog.btrim(coalesce(
        v_reference->>'graphNodeId', v_reference->>'id'
      )), '');
      begin v_snapshot_id := nullif(v_reference->>'graphSnapshotId', '')::uuid;
      exception when invalid_text_representation then v_snapshot_id := null; end;
      begin v_owner_id := nullif(v_reference->>'ownerId', '')::uuid;
      exception when invalid_text_representation then v_owner_id := null; end;
      begin v_owner_version_id := nullif(v_reference->>'ownerVersionId', '')::uuid;
      exception when invalid_text_representation then v_owner_version_id := null; end;
      begin v_owner_revision := nullif(v_reference->>'ownerRevision', '')::bigint;
      exception when invalid_text_representation then v_owner_revision := null; end;
      if v_node_id is null or v_snapshot_id is null then continue; end if;

      insert into public.outline_graph_links (
        project_id, review_id, outline_document_id, outline_version_id,
        outline_stable_id, relation_type, graph_snapshot_id,
        original_graph_node_id, effective_graph_node_id, target_kind,
        owner_type, owner_id, owner_source_path, owner_version_id, owner_revision,
        status
      ) values (
        v_review.project_id, v_review.id, v_review.target_id, v_review.target_version_id,
        v_stable_id, upper(v_reference->>'type'), v_snapshot_id,
        v_node_id, v_node_id, coalesce(nullif(v_reference->>'targetKind', ''), 'unknown'),
        nullif(v_reference->>'ownerType', ''), v_owner_id,
        nullif(v_reference->>'ownerSourcePath', ''), v_owner_version_id, v_owner_revision,
        case v_review.status
          when 'APPROVED' then 'APPROVED'
          when 'REJECTED' then 'REJECTED'
          when 'STALE' then 'STALE'
          when 'SUPERSEDED' then 'SUPERSEDED'
          else 'PENDING_REVIEW'
        end
      ) on conflict (
        review_id, outline_version_id, outline_stable_id, relation_type, original_graph_node_id
      ) do update set
        graph_snapshot_id = excluded.graph_snapshot_id,
        effective_graph_node_id = excluded.effective_graph_node_id,
        target_kind = excluded.target_kind,
        owner_type = excluded.owner_type,
        owner_id = excluded.owner_id,
        owner_source_path = excluded.owner_source_path,
        owner_version_id = excluded.owner_version_id,
        owner_revision = excluded.owner_revision,
        status = excluded.status,
        verification = 'DIRECT', needs_review = false, updated_at = now();
    end loop;
  end loop;
end;
$$;

create or replace function public.assert_outline_graph_links_current()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.story_document_versions%rowtype;
  v_active_snapshot_id uuid;
  v_unit jsonb;
  v_link public.outline_graph_links%rowtype;
  v_live_version_id uuid;
  v_live_revision bigint;
  v_candidate_node_id text;
  v_candidate_count integer;
  v_expected_link_count integer := 0;
  v_captured_link_count integer := 0;
begin
  if old.status is not distinct from new.status or new.status <> 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.review_type <> 'OUTLINE_PROPOSAL'
     or new.target_version_id is null then return new; end if;

  select * into v_version from public.story_document_versions
  where id = new.target_version_id and document_id = new.target_id;
  -- Existing proposals predate structured graph-link enforcement. Only proposals
  -- produced by the new AI workflow carry this marker and are approval-gated.
  if not found or v_version.content_json->>'outlineGraphLinksPolicyVersion' <> '1' then
    return new;
  end if;
  if jsonb_typeof(v_version.content_json->'outlineUnits') is distinct from 'array' then
    raise exception 'OUTLINE_GRAPH_LINK_REQUIRED';
  end if;
  for v_unit in select value from pg_catalog.jsonb_array_elements(v_version.content_json->'outlineUnits')
  loop
    if jsonb_typeof(v_unit->'references') is distinct from 'array'
       or pg_catalog.jsonb_array_length(v_unit->'references') = 0 then
      raise exception 'OUTLINE_GRAPH_LINK_REQUIRED';
    end if;
    v_expected_link_count := v_expected_link_count
      + pg_catalog.jsonb_array_length(v_unit->'references');
  end loop;

  perform public.capture_outline_graph_links(new.id);
  select count(*) into v_captured_link_count
  from public.outline_graph_links
  where review_id = new.id and outline_version_id = new.target_version_id;
  if v_captured_link_count <> v_expected_link_count then
    raise exception 'OUTLINE_GRAPH_LINK_REQUIRED';
  end if;
  select active_story_graph_snapshot_id into v_active_snapshot_id
  from public.projects where id = new.project_id for share;
  if v_active_snapshot_id is null then raise exception 'GRAPH_COVERAGE_STALE'; end if;

  for v_link in
    select * from public.outline_graph_links
    where review_id = new.id and outline_version_id = new.target_version_id
    for update
  loop
    if v_link.owner_id is not null then
      if v_link.owner_type = 'DOCUMENT' then
        select current_active_version_id, sync_revision into v_live_version_id, v_live_revision
        from public.story_documents
        where id = v_link.owner_id and project_id = new.project_id and sync_deleted_at is null
        for share;
      else
        select active_version_id, sync_revision into v_live_version_id, v_live_revision
        from public.story_entities
        where id = v_link.owner_id and project_id = new.project_id and sync_deleted_at is null
        for share;
      end if;
      if not found or v_live_version_id is distinct from v_link.owner_version_id
         or v_live_revision is distinct from v_link.owner_revision then
        update public.outline_graph_links set verification = 'STALE', status = 'STALE',
          needs_review = true, updated_at = now() where id = v_link.id;
        raise exception 'OUTLINE_GRAPH_LINK_STALE';
      end if;
    end if;

    select count(*), min(node.node_id) into v_candidate_count, v_candidate_node_id
    from public.story_graph_nodes node
    where node.snapshot_id = v_active_snapshot_id
      and upper(node.status) not in (
        'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
        'REJECTED', 'STALE', 'SUPERSEDED'
      )
      and (
        node.node_id = v_link.effective_graph_node_id
        or (
          v_link.owner_source_path is not null
          and lower(trim(both '/' from replace(coalesce(
            node.provenance_json->>'sourceFile', node.data_json->>'sourceRef', ''
          ), chr(92), '/')))
            = lower(trim(both '/' from replace(v_link.owner_source_path, chr(92), '/')))
        )
      );
    if v_candidate_count <> 1 then
      update public.outline_graph_links set verification = 'STALE', status = 'STALE',
        needs_review = true, updated_at = now() where id = v_link.id;
      raise exception 'OUTLINE_GRAPH_LINK_STALE';
    end if;
    update public.outline_graph_links set
      graph_snapshot_id = v_active_snapshot_id,
      effective_graph_node_id = v_candidate_node_id,
      verification = case when v_candidate_node_id = original_graph_node_id
        then 'DIRECT' else 'OWNER_STABLE_GRAPH_REMAP' end,
      needs_review = false, updated_at = now()
    where id = v_link.id;
  end loop;
  return new;
end;
$$;

create or replace function public.capture_outline_graph_links_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.capture_outline_graph_links(new.id);
  return new;
end;
$$;

create or replace function public.refresh_outline_graph_links_after_review_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_version_id is distinct from old.target_version_id then
    update public.outline_graph_links set status = 'SUPERSEDED', updated_at = now()
    where review_id = new.id and outline_version_id = old.target_version_id;
    perform public.capture_outline_graph_links(new.id);
  end if;
  if new.status is distinct from old.status then
    update public.outline_graph_links set status = case new.status
      when 'APPROVED' then 'APPROVED' when 'REJECTED' then 'REJECTED'
      when 'STALE' then 'STALE' when 'SUPERSEDED' then 'SUPERSEDED'
      else 'PENDING_REVIEW' end,
      updated_at = now()
    where review_id = new.id and outline_version_id = new.target_version_id;
  end if;
  return new;
end;
$$;

create or replace function public.story_outline_effective_graph_refs(p_outline_version_id uuid)
returns table (
  outline_stable_id text, relation_type text, original_graph_node_id text,
  effective_graph_node_id text, owner_id uuid, owner_source_path text,
  verification text, needs_review boolean
)
language sql
security definer
set search_path = ''
stable
as $$
  select link.outline_stable_id, link.relation_type, link.original_graph_node_id,
    link.effective_graph_node_id, link.owner_id, link.owner_source_path,
    link.verification, link.needs_review
  from public.outline_graph_links link
  where link.outline_version_id = p_outline_version_id
    and link.status in ('PENDING_REVIEW', 'APPROVED', 'STALE')
  order by link.outline_stable_id, link.relation_type, link.original_graph_node_id;
$$;

drop trigger if exists capture_outline_graph_links_on_review_insert on public.review_items;
create trigger capture_outline_graph_links_on_review_insert
after insert on public.review_items
for each row execute function public.capture_outline_graph_links_after_insert();

drop trigger if exists aa_remap_outline_graph_links_before_approval on public.review_items;
create trigger aa_remap_outline_graph_links_before_approval
before update of status on public.review_items
for each row execute function public.assert_outline_graph_links_current();

drop trigger if exists refresh_outline_graph_links_on_review_update on public.review_items;
create trigger refresh_outline_graph_links_on_review_update
after update of target_version_id, status on public.review_items
for each row execute function public.refresh_outline_graph_links_after_review_update();

do $$
declare v_review record;
begin
  for v_review in select id from public.review_items
    where target_type = 'DOCUMENT' and review_type = 'OUTLINE_PROPOSAL'
      and target_version_id is not null
  loop perform public.capture_outline_graph_links(v_review.id); end loop;
end;
$$;

alter table public.outline_graph_links enable row level security;
revoke all on table public.outline_graph_links from public, anon, authenticated;
revoke execute on function public.create_story_motif_proposal(
  uuid, text, text, text, text, text, text, text[], text[], text[], text
) from public, anon, authenticated;
revoke execute on function public.capture_outline_graph_links(uuid) from public, anon, authenticated;
revoke execute on function public.capture_outline_graph_links_after_insert() from public, anon, authenticated;
revoke execute on function public.assert_outline_graph_links_current() from public, anon, authenticated;
revoke execute on function public.refresh_outline_graph_links_after_review_update() from public, anon, authenticated;
revoke execute on function public.story_outline_effective_graph_refs(uuid) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.outline_graph_links to service_role;
    grant execute on function public.create_story_motif_proposal(
      uuid, text, text, text, text, text, text, text[], text[], text[], text
    ) to service_role;
    grant execute on function public.capture_outline_graph_links(uuid) to service_role;
    grant execute on function public.story_outline_effective_graph_refs(uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
