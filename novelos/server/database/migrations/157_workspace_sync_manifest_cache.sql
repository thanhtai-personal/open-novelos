-- PERF-03B: lazy, version-safe canonical manifest cache.
-- No migration is applied by adding this source file. All cached records
-- are non-body metadata with canonical contentHash computed by Nest.
create table if not exists public.workspace_sync_manifest_epoch (
  project_id uuid primary key references public.projects(id) on delete cascade,
  generation bigint not null default 0 check (generation >= 0)
);
create table if not exists public.workspace_sync_manifest_cache (
  project_id uuid primary key references public.projects(id) on delete cascade,
  generation bigint not null,
  records_json jsonb not null check (jsonb_typeof(records_json) = 'array'),
  created_at timestamptz not null default now()
);
alter table public.workspace_sync_manifest_epoch enable row level security;
alter table public.workspace_sync_manifest_cache enable row level security;
revoke all on public.workspace_sync_manifest_epoch from public, anon, authenticated;
revoke all on public.workspace_sync_manifest_cache from public, anon, authenticated;
grant select, insert, update, delete on public.workspace_sync_manifest_epoch to service_role;
grant select, insert, update, delete on public.workspace_sync_manifest_cache to service_role;

-- Mutation and cache writes serialize on one generation row. No stale
-- backfill may replace a newer generation, even during concurrent edits.
create or replace function public.workspace_sync_manifest_touch(p_project_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_project_id is null then return; end if;
  insert into public.workspace_sync_manifest_epoch(project_id, generation)
    values (p_project_id, 1)
  on conflict (project_id) do update
    set generation = public.workspace_sync_manifest_epoch.generation + 1;
  delete from public.workspace_sync_manifest_cache where project_id = p_project_id;
end;
$$;

create or replace function public.workspace_sync_manifest_invalidate_row()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_old_project uuid;
  v_new_project uuid;
  v_old_id uuid;
  v_new_id uuid;
begin
  if tg_table_name = 'story_document_versions' then
    if tg_op <> 'INSERT' then
      v_old_id := (to_jsonb(old)->>'document_id')::uuid;
      select project_id into v_old_project from public.story_documents where id = v_old_id;
    end if;
    if tg_op <> 'DELETE' then
      v_new_id := (to_jsonb(new)->>'document_id')::uuid;
      select project_id into v_new_project from public.story_documents where id = v_new_id;
    end if;
  elsif tg_table_name = 'story_entity_versions' then
    if tg_op <> 'INSERT' then
      v_old_id := (to_jsonb(old)->>'entity_id')::uuid;
      select project_id into v_old_project from public.story_entities where id = v_old_id;
    end if;
    if tg_op <> 'DELETE' then
      v_new_id := (to_jsonb(new)->>'entity_id')::uuid;
      select project_id into v_new_project from public.story_entities where id = v_new_id;
    end if;
  else
    if tg_op <> 'INSERT' then
      v_old_project := (to_jsonb(old)->>'project_id')::uuid;
    end if;
    if tg_op <> 'DELETE' then
      v_new_project := (to_jsonb(new)->>'project_id')::uuid;
    end if;
  end if;
  if v_old_project is not null then
    perform public.workspace_sync_manifest_touch(v_old_project);
  end if;
  if v_new_project is not null and v_new_project is distinct from v_old_project then
    perform public.workspace_sync_manifest_touch(v_new_project);
  end if;
  return null; -- AFTER ROW trigger; original change already occurred.
end;
$$;

-- This list covers every base input used by snapshotForUser(), including
-- out-of-band version/approval edits. Do not replace with sync_revision checks.
do $$
declare v_table text;
begin
  foreach v_table in array array[
    'story_documents', 'story_document_versions',
    'story_entities', 'story_entity_versions',
    'story_ideas', 'story_motifs', 'story_skills'
  ] loop
    execute format('drop trigger if exists workspace_sync_manifest_invalidate on public.%I', v_table);
    execute format(
      'create trigger workspace_sync_manifest_invalidate after insert or update or delete on public.%I for each row execute function public.workspace_sync_manifest_invalidate_row()',
      v_table
    );
  end loop;
end;
$$;

create or replace function public.workspace_sync_manifest_read(p_project_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'generation', coalesce(e.generation, 0),
    'records', c.records_json
  )
  from (select p_project_id as project_id) p
  left join public.workspace_sync_manifest_epoch e using (project_id)
  left join public.workspace_sync_manifest_cache c
    on c.project_id = p.project_id
   and c.generation = coalesce(e.generation, 0);
$$;

create or replace function public.workspace_sync_manifest_store(
  p_project_id uuid, p_expected_generation bigint, p_records jsonb
) returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_generation bigint;
begin
  if jsonb_typeof(p_records) is distinct from 'array' then
    raise exception 'MANIFEST_CACHE_RECORDS_INVALID';
  end if;
  insert into public.workspace_sync_manifest_epoch(project_id, generation)
    values (p_project_id, 0) on conflict (project_id) do nothing;
  select generation into v_generation
    from public.workspace_sync_manifest_epoch
    where project_id = p_project_id for update;
  if v_generation is distinct from p_expected_generation then
    return false;
  end if;
  insert into public.workspace_sync_manifest_cache(project_id, generation, records_json)
    values (p_project_id, v_generation, p_records)
  on conflict (project_id) do update set
    generation = excluded.generation,
    records_json = excluded.records_json,
    created_at = now();
  return true;
end;
$$;

revoke all on function public.workspace_sync_manifest_touch(uuid) from public, anon, authenticated;
revoke all on function public.workspace_sync_manifest_invalidate_row() from public, anon, authenticated;
revoke all on function public.workspace_sync_manifest_read(uuid) from public, anon, authenticated;
revoke all on function public.workspace_sync_manifest_store(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.workspace_sync_manifest_read(uuid) to service_role;
grant execute on function public.workspace_sync_manifest_store(uuid, bigint, jsonb) to service_role;
