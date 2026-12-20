-- Persist the existing NovelOS unified story graph as immutable Cloud projections.
-- Local project source remains authoritative. Only a completely uploaded and
-- validated snapshot can become active for a project.

create table if not exists public.story_graph_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  status text not null default 'UPLOADING'
    check (status in ('UPLOADING', 'ACTIVE', 'SUPERSEDED', 'FAILED')),
  schema_version text not null,
  generated_at timestamptz,
  source_knowledge_version text,
  content_hash text not null,
  expected_node_count integer not null check (expected_node_count >= 0),
  expected_edge_count integer not null check (expected_edge_count >= 0),
  view_metadata_json jsonb not null default '{}'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  activated_at timestamptz
);

create index if not exists idx_story_graph_snapshots_project_status
  on public.story_graph_snapshots(project_id, status, created_at desc);

create unique index if not exists idx_story_graph_snapshots_one_active
  on public.story_graph_snapshots(project_id)
  where status = 'ACTIVE';

create table if not exists public.story_graph_nodes (
  snapshot_id uuid not null references public.story_graph_snapshots(id) on delete cascade,
  node_id text not null,
  kind text not null,
  subtype text not null default '',
  label text not null,
  status text not null default '',
  provenance_json jsonb not null default '{}'::jsonb,
  data_json jsonb not null default '{}'::jsonb,
  primary key (snapshot_id, node_id),
  unique (snapshot_id, node_id)
);

create index if not exists idx_story_graph_nodes_snapshot_kind
  on public.story_graph_nodes(snapshot_id, kind);

create table if not exists public.story_graph_edges (
  snapshot_id uuid not null references public.story_graph_snapshots(id) on delete cascade,
  edge_id text not null,
  kind text not null,
  from_node_id text not null,
  to_node_id text not null,
  scope text,
  role text,
  primary key (snapshot_id, edge_id),
  foreign key (snapshot_id, from_node_id)
    references public.story_graph_nodes(snapshot_id, node_id) on delete cascade,
  foreign key (snapshot_id, to_node_id)
    references public.story_graph_nodes(snapshot_id, node_id) on delete cascade,
  check (from_node_id <> to_node_id)
);

create index if not exists idx_story_graph_edges_snapshot_from
  on public.story_graph_edges(snapshot_id, from_node_id);

create index if not exists idx_story_graph_edges_snapshot_to
  on public.story_graph_edges(snapshot_id, to_node_id);

alter table public.projects
  add column if not exists active_story_graph_snapshot_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'projects_active_story_graph_snapshot_fk'
  ) then
    alter table public.projects
      add constraint projects_active_story_graph_snapshot_fk
      foreign key (active_story_graph_snapshot_id)
      references public.story_graph_snapshots(id)
      on delete set null;
  end if;
end;
$$;

create or replace function public.activate_story_graph_snapshot(
  p_project_id uuid,
  p_snapshot_id uuid,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_snapshot public.story_graph_snapshots;
  v_node_count integer;
  v_edge_count integer;
begin
  if not public.can_manage_story_project(p_project_id, p_actor_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  perform 1 from public.projects where id = p_project_id for update;

  select *
  into v_snapshot
  from public.story_graph_snapshots
  where id = p_snapshot_id
    and project_id = p_project_id
  for update;

  if not found then
    raise exception 'STORY_GRAPH_SNAPSHOT_NOT_FOUND';
  end if;
  if v_snapshot.status <> 'UPLOADING' then
    raise exception 'STORY_GRAPH_SNAPSHOT_NOT_UPLOADING';
  end if;

  select count(*) into v_node_count
  from public.story_graph_nodes
  where snapshot_id = p_snapshot_id;

  select count(*) into v_edge_count
  from public.story_graph_edges
  where snapshot_id = p_snapshot_id;

  if v_node_count <> v_snapshot.expected_node_count then
    raise exception 'STORY_GRAPH_NODE_COUNT_MISMATCH';
  end if;
  if v_edge_count <> v_snapshot.expected_edge_count then
    raise exception 'STORY_GRAPH_EDGE_COUNT_MISMATCH';
  end if;

  update public.story_graph_snapshots
  set status = 'SUPERSEDED'
  where project_id = p_project_id
    and status = 'ACTIVE';

  update public.story_graph_snapshots
  set status = 'ACTIVE', activated_at = now()
  where id = p_snapshot_id;

  update public.projects
  set active_story_graph_snapshot_id = p_snapshot_id
  where id = p_project_id;

  return jsonb_build_object(
    'snapshotId', p_snapshot_id,
    'contentHash', v_snapshot.content_hash,
    'nodeCount', v_node_count,
    'edgeCount', v_edge_count,
    'status', 'ACTIVE'
  );
end;
$$;

alter table public.story_graph_snapshots enable row level security;
alter table public.story_graph_nodes enable row level security;
alter table public.story_graph_edges enable row level security;

drop policy if exists story_graph_snapshots_owner_read on public.story_graph_snapshots;
create policy story_graph_snapshots_owner_read
on public.story_graph_snapshots for select
to authenticated
using (public.can_manage_story_project(project_id, auth.uid()));

drop policy if exists story_graph_nodes_owner_read on public.story_graph_nodes;
create policy story_graph_nodes_owner_read
on public.story_graph_nodes for select
to authenticated
using (
  exists (
    select 1
    from public.story_graph_snapshots snapshot
    where snapshot.id = story_graph_nodes.snapshot_id
      and public.can_manage_story_project(snapshot.project_id, auth.uid())
  )
);

drop policy if exists story_graph_edges_owner_read on public.story_graph_edges;
create policy story_graph_edges_owner_read
on public.story_graph_edges for select
to authenticated
using (
  exists (
    select 1
    from public.story_graph_snapshots snapshot
    where snapshot.id = story_graph_edges.snapshot_id
      and public.can_manage_story_project(snapshot.project_id, auth.uid())
  )
);

revoke all on table public.story_graph_snapshots from public, anon, authenticated;
revoke all on table public.story_graph_nodes from public, anon, authenticated;
revoke all on table public.story_graph_edges from public, anon, authenticated;
revoke execute on function public.activate_story_graph_snapshot(uuid, uuid, uuid)
from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.story_graph_snapshots to service_role;
    grant select, insert, update, delete on table public.story_graph_nodes to service_role;
    grant select, insert, update, delete on table public.story_graph_edges to service_role;
    grant execute on function public.activate_story_graph_snapshot(uuid, uuid, uuid) to service_role;
  end if;
end;
$$;
