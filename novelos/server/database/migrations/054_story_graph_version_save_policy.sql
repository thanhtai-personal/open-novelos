-- Story Graph is one versioned owner per project. Normal sync rewrites its
-- current version; an explicit upgrade creates the next graph version.

alter table public.story_graph_snapshots
  add column if not exists version_number integer;

with numbered as (
  select id, row_number() over (partition by project_id order by created_at, id) as version_number
  from public.story_graph_snapshots
)
update public.story_graph_snapshots snapshot
set version_number = numbered.version_number
from numbered
where numbered.id = snapshot.id
  and snapshot.version_number is null;

alter table public.story_graph_snapshots
  alter column version_number set not null;
create unique index if not exists idx_story_graph_snapshots_project_version
  on public.story_graph_snapshots(project_id, version_number);
