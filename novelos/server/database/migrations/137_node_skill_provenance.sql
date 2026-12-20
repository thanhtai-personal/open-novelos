-- A document version may contain several outline units. Resource usage remains
-- artifact-level; this child record attributes verified reads and AI reports to
-- one unit of one immutable content version without changing story content.
create table if not exists public.story_node_skill_provenance (
  project_id uuid not null references public.projects(id) on delete cascade,
  content_version_id uuid not null references public.story_document_versions(id) on delete cascade,
  node_stable_id text not null check (length(btrim(node_stable_id)) between 1 and 160),
  skill_id uuid not null,
  skill_name text not null,
  skill_version integer not null check (skill_version > 0),
  skill_scope text not null check (skill_scope in ('GLOBAL', 'AUTHOR', 'PROJECT')),
  usage_stage text not null check (usage_stage in ('GENERATION', 'REVISION', 'CRITIQUE', 'VALIDATION')),
  usage_status text not null check (usage_status in ('LOADED', 'APPLIED_REPORTED', 'EXECUTED')),
  evidence_ref text,
  evidence_json jsonb,
  run_id text not null,
  used_at timestamptz not null,
  primary key (content_version_id, node_stable_id, skill_id, usage_stage, usage_status, run_id),
  constraint story_node_skill_executed_evidence check
    (usage_status <> 'EXECUTED' or (evidence_ref is not null and evidence_json is not null))
);

create index if not exists story_node_skill_provenance_project_version_idx
  on public.story_node_skill_provenance(project_id, content_version_id, node_stable_id);

alter table public.story_node_skill_provenance enable row level security;
revoke all on table public.story_node_skill_provenance from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.story_node_skill_provenance to service_role;
  end if;
end $$;

-- Approval copies a PROPOSAL into the mutable WORKING version for existing
-- documents. Store the exact approved source instead of guessing from equal
-- text, which could be repeated or restored by an unrelated edit.
alter table public.story_document_versions
  add column if not exists skill_provenance_source_version_id uuid
    references public.story_document_versions(id) on delete set null;

create or replace function public.clear_story_skill_provenance_on_content_edit()
returns trigger language plpgsql as $$
begin
  if old.content_md is distinct from new.content_md
    or old.content_json is distinct from new.content_json then
    new.skill_provenance_source_version_id := null;
  end if;
  return new;
end $$;

drop trigger if exists clear_story_skill_provenance_on_content_edit on public.story_document_versions;
create trigger clear_story_skill_provenance_on_content_edit
before update of content_md, content_json on public.story_document_versions
for each row execute function public.clear_story_skill_provenance_on_content_edit();

create or replace function public.link_approved_story_skill_provenance()
returns trigger language plpgsql as $$
declare
  v_proposal public.story_document_versions;
  v_active_id uuid;
begin
  if new.status <> 'APPROVED' or old.status = 'APPROVED'
    or new.target_type <> 'DOCUMENT' or new.target_version_id is null then
    return new;
  end if;
  select * into v_proposal from public.story_document_versions
  where id = new.target_version_id and document_id = new.target_id;
  if not found then return new; end if;
  select current_active_version_id into v_active_id from public.story_documents
  where id = new.target_id and project_id = new.project_id;
  if v_active_id is null then return new; end if;
  update public.story_document_versions active_version
  set skill_provenance_source_version_id = v_proposal.id
  where active_version.id = v_active_id
    and active_version.document_id = new.target_id
    and active_version.content_md is not distinct from v_proposal.content_md
    and active_version.content_json is not distinct from v_proposal.content_json;
  return new;
end $$;

drop trigger if exists link_approved_story_skill_provenance on public.review_items;
create trigger link_approved_story_skill_provenance
after update of status on public.review_items
for each row execute function public.link_approved_story_skill_provenance();

create or replace function public.check_story_node_skill_provenance_owner()
returns trigger language plpgsql as $$
begin
  if not exists (
    select 1 from public.story_document_versions version_row
    join public.story_documents document_row on document_row.id = version_row.document_id
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(version_row.content_json->'outlineUnits') = 'array'
        then version_row.content_json->'outlineUnits' else '[]'::jsonb end
    ) as unit(value)
    where version_row.id = new.content_version_id
      and document_row.project_id = new.project_id
      and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
      and unit.value->>'stableId' = new.node_stable_id
  ) then raise exception 'NODE_SKILL_VERSION_OR_UNIT_MISMATCH'; end if;
  return new;
end $$;

drop trigger if exists check_story_node_skill_provenance_owner on public.story_node_skill_provenance;
create trigger check_story_node_skill_provenance_owner
before insert or update on public.story_node_skill_provenance
for each row execute function public.check_story_node_skill_provenance_owner();

-- Both cloud rebuild and snapshot upload pass through story_graph_nodes. Replace
-- any client-supplied skill metadata with the version-bound server record.
create or replace function public.attach_story_graph_node_skill_provenance()
returns trigger language plpgsql as $$
declare
  v_version_id uuid;
  v_document_id uuid;
  v_source_id uuid;
  v_skill_rows jsonb;
begin
  if new.kind <> 'outline' then return new; end if;
  new.data_json := coalesce(new.data_json, '{}'::jsonb) - 'skillProvenance' - 'contentVersionId';
  new.provenance_json := coalesce(new.provenance_json, '{}'::jsonb) - 'contentVersionId';
  if new.provenance_json->>'source' is distinct from 'cloud-outline-current' then return new; end if;
  if coalesce(new.provenance_json->>'versionId', '') !~
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return new;
  end if;
  v_version_id := (new.provenance_json->>'versionId')::uuid;
  if coalesce(new.provenance_json->>'documentId', '') !~
    '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return new;
  end if;
  v_document_id := (new.provenance_json->>'documentId')::uuid;
  if new.node_id <> ('outline:' || v_document_id::text || ':' || coalesce(new.data_json->>'stableId', ''))
    then return new; end if;
  select current_version.skill_provenance_source_version_id into v_source_id
  from public.story_document_versions current_version
  join public.story_documents document_row
    on document_row.id = current_version.document_id
  where current_version.id = v_version_id
    and document_row.id = v_document_id
    and document_row.current_active_version_id = current_version.id
    and current_version.status in ('APPROVED', 'PUBLISHED')
    and exists (
      select 1 from jsonb_array_elements(
        case when jsonb_typeof(current_version.content_json->'outlineUnits') = 'array'
          then current_version.content_json->'outlineUnits' else '[]'::jsonb end
      ) as unit(value)
      where unit.value->>'stableId' = new.data_json->>'stableId'
    )
    and document_row.project_id = (select project_id from public.story_graph_snapshots where id = new.snapshot_id);
  if v_source_id is null then return new; end if;
  select jsonb_agg(jsonb_build_object(
    'skillId', skill_id, 'skillName', skill_name,
    'skillVersion', skill_version, 'skillScope', skill_scope,
    'usageStage', usage_stage, 'usageStatus', usage_status,
    'evidenceRef', evidence_ref, 'evidence', evidence_json, 'runId', run_id,
    'contentVersionId', content_version_id, 'nodeId', new.node_id,
    'usedAt', used_at
  ) order by used_at, skill_name, usage_status)
  into v_skill_rows
  from public.story_node_skill_provenance
  where project_id = (select project_id from public.story_graph_snapshots where id = new.snapshot_id)
    and content_version_id = v_source_id
    and node_stable_id = new.data_json->>'stableId';
  new.data_json := new.data_json || jsonb_build_object('contentVersionId', v_source_id);
  new.provenance_json := new.provenance_json || jsonb_build_object('contentVersionId', v_source_id);
  if v_skill_rows is not null then
    new.data_json := new.data_json || jsonb_build_object('skillProvenance', v_skill_rows);
  end if;
  return new;
end $$;

drop trigger if exists attach_story_graph_node_skill_provenance on public.story_graph_nodes;
create trigger attach_story_graph_node_skill_provenance
before insert or update of data_json, provenance_json on public.story_graph_nodes
for each row execute function public.attach_story_graph_node_skill_provenance();
