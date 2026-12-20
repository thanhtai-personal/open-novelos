-- Story content has one mutable WORKING version and explicit immutable RELEASE
-- versions. Review proposals are not version releases and share their base's
-- version number until the author accepts them.

alter table public.story_document_versions
  add column if not exists version_kind text not null default 'WORKING'
  check (version_kind in ('WORKING', 'RELEASE', 'PROPOSAL', 'SNAPSHOT'));
alter table public.story_entity_versions
  add column if not exists version_kind text not null default 'WORKING'
  check (version_kind in ('WORKING', 'RELEASE', 'PROPOSAL', 'SNAPSHOT'));

alter table public.story_document_versions
  add column if not exists proposal_metadata_json jsonb not null default '{}'::jsonb;
alter table public.story_entity_versions
  add column if not exists proposal_metadata_json jsonb not null default '{}'::jsonb;
alter table public.story_document_versions
  add column if not exists base_owner_revision bigint;
alter table public.story_entity_versions
  add column if not exists base_owner_revision bigint;

alter table public.story_graph_snapshots
  add column if not exists version_kind text not null default 'WORKING'
  check (version_kind in ('WORKING', 'RELEASE', 'SNAPSHOT'));

alter table public.story_document_versions
  drop constraint if exists story_document_versions_document_id_version_number_key;
alter table public.story_entity_versions
  drop constraint if exists story_entity_versions_entity_id_version_number_key;
drop index if exists public.idx_story_graph_snapshots_project_version;

-- Keep only versions explicitly created by the old upgrade action as releases.
-- Approved proposal rows remain proposal history, not release numbers.
update public.story_document_versions version_row
set version_kind = case
  when version_row.change_summary = 'Explicit author version upgrade' then 'RELEASE'
  when document_row.current_active_version_id = version_row.id then 'WORKING'
  when version_row.status = 'PENDING_REVIEW' or exists (
    select 1 from public.review_items review_row
    where review_row.target_type = 'DOCUMENT'
      and review_row.target_version_id = version_row.id
  ) then 'PROPOSAL'
  else 'SNAPSHOT'
end
from public.story_documents document_row
where document_row.id = version_row.document_id;

update public.story_entity_versions version_row
set version_kind = case
  when version_row.change_summary = 'Explicit entity version upgrade' then 'RELEASE'
  when entity_row.active_version_id = version_row.id then 'WORKING'
  when version_row.status = 'PENDING_REVIEW' or exists (
    select 1 from public.review_items review_row
    where review_row.target_type = 'ENTITY'
      and review_row.target_version_id = version_row.id
  ) then 'PROPOSAL'
  else 'SNAPSHOT'
end
from public.story_entities entity_row
where entity_row.id = version_row.entity_id;

-- Legacy proposals cannot be safely matched to an owner revision because the
-- previous schema tracked active version IDs while WORKING rows could mutate
-- in place. Require them to be recreated against the live owner.
update public.story_document_versions
set status = 'STALE'
where version_kind = 'PROPOSAL' and status = 'PENDING_REVIEW';
update public.review_items review_row
set status = 'STALE'
from public.story_document_versions proposal
where review_row.target_type = 'DOCUMENT'
  and review_row.target_version_id = proposal.id
  and proposal.version_kind = 'PROPOSAL'
  and proposal.status = 'STALE'
  and review_row.status = 'PENDING_REVIEW';
update public.story_entity_versions
set status = 'STALE'
where version_kind = 'PROPOSAL' and status = 'PENDING_REVIEW';
update public.review_items review_row
set status = 'STALE'
from public.story_entity_versions proposal
where review_row.target_type = 'ENTITY'
  and review_row.target_version_id = proposal.id
  and proposal.version_kind = 'PROPOSAL'
  and proposal.status = 'STALE'
  and review_row.status = 'PENDING_REVIEW';

-- Previous graph saves incremented on every editor mutation. Preserve those
-- snapshots for recovery, but do not label automatic edits as releases.
update public.story_graph_snapshots
set version_kind = case when status = 'ACTIVE' then 'WORKING' else 'SNAPSHOT' end,
    version_number = 1;

-- Normalize release numbers and place each active working copy directly after
-- its last explicit release. Old proposal-generated number inflation is removed.
with numbered as (
  select id, row_number() over (partition by document_id order by created_at, id)::integer as n
  from public.story_document_versions where version_kind = 'RELEASE'
)
update public.story_document_versions version_row
set version_number = numbered.n
from numbered where numbered.id = version_row.id;

with numbered as (
  select id, row_number() over (partition by entity_id order by created_at, id)::integer as n
  from public.story_entity_versions where version_kind = 'RELEASE'
)
update public.story_entity_versions version_row
set version_number = numbered.n
from numbered where numbered.id = version_row.id;

update public.story_document_versions active
set version_number = coalesce((
  select max(release.version_number)
  from public.story_document_versions release
  where release.document_id = active.document_id and release.version_kind = 'RELEASE'
), 0) + 1
from public.story_documents owner_row
where owner_row.current_active_version_id = active.id
  and active.version_kind = 'WORKING';
-- Preserve legacy explicit-release actions even when the old implementation
-- left the released row active. Convert it to a release and immediately fork a
-- mutable working copy, matching the new author-selected release semantics.
do $$
declare
  v_owner public.story_documents;
  v_release public.story_document_versions;
  v_working public.story_document_versions;
  v_next integer;
begin
  for v_owner in
    select document_row.*
    from public.story_documents document_row
    join public.story_document_versions version_row
      on version_row.id = document_row.current_active_version_id
     and version_row.version_kind = 'RELEASE'
    order by document_row.id
    for update of document_row
  loop
    select * into v_release from public.story_document_versions
    where id = v_owner.current_active_version_id and document_id = v_owner.id for update;
    select coalesce(max(version_number), 0) + 1 into v_next
    from public.story_document_versions
    where document_id = v_owner.id and version_kind = 'RELEASE';
    insert into public.story_document_versions(
      document_id, version_number, version_kind, status, content_md, content_json,
      base_version_id, knowledge_version, created_by_type, created_by_id,
      change_summary, reviewed_by, reviewed_at
    ) values (
      v_owner.id, v_next, 'WORKING', 'APPROVED', v_release.content_md, v_release.content_json,
      v_release.id, v_release.knowledge_version, 'SYSTEM', 'migration-064',
      'Working copy cloned from legacy explicit release v' || v_release.version_number,
      v_release.reviewed_by, now()
    ) returning * into v_working;
    update public.story_documents set current_active_version_id = v_working.id
    where id = v_owner.id;
  end loop;
end;
$$;

update public.story_entity_versions active
set version_number = coalesce((
  select max(release.version_number)
  from public.story_entity_versions release
  where release.entity_id = active.entity_id and release.version_kind = 'RELEASE'
), 0) + 1
from public.story_entities owner_row
where owner_row.active_version_id = active.id
  and active.version_kind = 'WORKING';

do $$
declare
  v_owner public.story_entities;
  v_release public.story_entity_versions;
  v_working public.story_entity_versions;
  v_next integer;
begin
  for v_owner in
    select entity_row.*
    from public.story_entities entity_row
    join public.story_entity_versions version_row
      on version_row.id = entity_row.active_version_id
     and version_row.version_kind = 'RELEASE'
    order by entity_row.id
    for update of entity_row
  loop
    select * into v_release from public.story_entity_versions
    where id = v_owner.active_version_id and entity_id = v_owner.id for update;
    select coalesce(max(version_number), 0) + 1 into v_next
    from public.story_entity_versions
    where entity_id = v_owner.id and version_kind = 'RELEASE';
    insert into public.story_entity_versions(
      entity_id, version_number, version_kind, status, data_json, content_md,
      base_version_id, knowledge_version, created_by_type, created_by_id,
      change_summary, reviewed_by, reviewed_at
    ) values (
      v_owner.id, v_next, 'WORKING', 'APPROVED', v_release.data_json, v_release.content_md,
      v_release.id, v_release.knowledge_version, 'SYSTEM', 'migration-064',
      'Working copy cloned from legacy explicit release v' || v_release.version_number,
      v_release.reviewed_by, now()
    ) returning * into v_working;
    update public.story_entities set active_version_id = v_working.id
    where id = v_owner.id;
  end loop;
end;
$$;

update public.story_document_versions proposal
set version_number = coalesce(
  (select base.version_number from public.story_document_versions base where base.id = proposal.base_version_id),
  (select active.version_number from public.story_documents owner_row
    join public.story_document_versions active on active.id = owner_row.current_active_version_id
    where owner_row.id = proposal.document_id),
  1
)
where proposal.version_kind = 'PROPOSAL';

update public.story_entity_versions proposal
set version_number = coalesce(
  (select base.version_number from public.story_entity_versions base where base.id = proposal.base_version_id),
  (select active.version_number from public.story_entities owner_row
    join public.story_entity_versions active on active.id = owner_row.active_version_id
    where owner_row.id = proposal.entity_id),
  1
)
where proposal.version_kind = 'PROPOSAL';

-- A migration-created working copy changes the active base. Any still-pending
-- proposal against that old base must become stale rather than silently apply.
update public.story_document_versions proposal
set status = 'STALE'
from public.review_items review_row, public.story_documents owner_row
where proposal.version_kind = 'PROPOSAL'
  and proposal.status = 'PENDING_REVIEW'
  and review_row.target_type = 'DOCUMENT'
  and review_row.target_version_id = proposal.id
  and owner_row.id = proposal.document_id
  and owner_row.current_active_version_id is distinct from proposal.base_version_id;
update public.review_items review_row
set status = 'STALE'
from public.story_document_versions proposal
where review_row.target_type = 'DOCUMENT'
  and review_row.target_version_id = proposal.id
  and proposal.status = 'STALE'
  and review_row.status = 'PENDING_REVIEW';
update public.story_entity_versions proposal
set status = 'STALE'
from public.review_items review_row, public.story_entities owner_row
where proposal.version_kind = 'PROPOSAL'
  and proposal.status = 'PENDING_REVIEW'
  and review_row.target_type = 'ENTITY'
  and review_row.target_version_id = proposal.id
  and owner_row.id = proposal.entity_id
  and owner_row.active_version_id is distinct from proposal.base_version_id;
update public.review_items review_row
set status = 'STALE'
from public.story_entity_versions proposal
where review_row.target_type = 'ENTITY'
  and review_row.target_version_id = proposal.id
  and proposal.status = 'STALE'
  and review_row.status = 'PENDING_REVIEW';

create unique index if not exists idx_story_document_release_version
  on public.story_document_versions(document_id, version_number)
  where version_kind = 'RELEASE';
create unique index if not exists idx_story_entity_release_version
  on public.story_entity_versions(entity_id, version_number)
  where version_kind = 'RELEASE';
create unique index if not exists idx_story_document_single_working_version
  on public.story_document_versions(document_id)
  where version_kind = 'WORKING';
create unique index if not exists idx_story_entity_single_working_version
  on public.story_entity_versions(entity_id)
  where version_kind = 'WORKING';
create index if not exists idx_story_graph_snapshot_project_version
  on public.story_graph_snapshots(project_id, version_number, created_at desc);

comment on column public.story_document_versions.version_kind is
  'WORKING is the sole mutable active owner; RELEASE is an immutable author-created snapshot; PROPOSAL is a review candidate, not a version increment; SNAPSHOT preserves legacy recovery history.';
comment on column public.story_entity_versions.version_kind is
  'WORKING is the sole mutable active owner; RELEASE is an immutable author-created snapshot; PROPOSAL is a review candidate, not a version increment; SNAPSHOT preserves legacy recovery history.';
comment on column public.story_document_versions.base_owner_revision is
  'Owner sync_revision captured when this proposal was created; approval requires the owner to remain at this exact revision.';
comment on column public.story_entity_versions.base_owner_revision is
  'Owner sync_revision captured when this proposal was created; approval requires the owner to remain at this exact revision.';
comment on column public.story_graph_snapshots.version_kind is
  'WORKING is the active mutable graph; RELEASE is its immutable explicit version snapshot; SNAPSHOT is a same-version recovery copy created by ordinary edits.';

-- A WORKING row keeps its version UUID while content is edited in place. The
-- owner revision therefore invalidates proposals even while base_version_id
-- still matches the same UUID.
create or replace function public.invalidate_stale_story_document_proposals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sync_revision is not distinct from old.sync_revision
    and new.current_active_version_id is not distinct from old.current_active_version_id then
    return new;
  end if;

  update public.story_document_versions proposal
  set status = 'STALE'
  where proposal.document_id = new.id
    and proposal.version_kind = 'PROPOSAL'
    and proposal.status = 'PENDING_REVIEW'
    and proposal.base_version_id is not distinct from new.current_active_version_id
    and proposal.base_owner_revision is distinct from new.sync_revision;

  update public.review_items review_row
  set status = 'STALE'
  from public.story_document_versions proposal
  where review_row.target_type = 'DOCUMENT'
    and review_row.target_version_id = proposal.id
    and proposal.document_id = new.id
    and proposal.version_kind = 'PROPOSAL'
    and proposal.status = 'STALE'
    and review_row.status = 'PENDING_REVIEW';
  return new;
end;
$$;

create or replace function public.invalidate_stale_story_entity_proposals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sync_revision is not distinct from old.sync_revision
    and new.active_version_id is not distinct from old.active_version_id then
    return new;
  end if;

  update public.story_entity_versions proposal
  set status = 'STALE'
  where proposal.entity_id = new.id
    and proposal.version_kind = 'PROPOSAL'
    and proposal.status = 'PENDING_REVIEW'
    and proposal.base_version_id is not distinct from new.active_version_id
    and proposal.base_owner_revision is distinct from new.sync_revision;

  update public.review_items review_row
  set status = 'STALE'
  from public.story_entity_versions proposal
  where review_row.target_type = 'ENTITY'
    and review_row.target_version_id = proposal.id
    and proposal.entity_id = new.id
    and proposal.version_kind = 'PROPOSAL'
    and proposal.status = 'STALE'
    and review_row.status = 'PENDING_REVIEW';
  return new;
end;
$$;

drop trigger if exists invalidate_stale_document_proposals on public.story_documents;
create trigger invalidate_stale_document_proposals
after update of sync_revision, current_active_version_id on public.story_documents
for each row execute function public.invalidate_stale_story_document_proposals();

drop trigger if exists invalidate_stale_entity_proposals on public.story_entities;
create trigger invalidate_stale_entity_proposals
after update of sync_revision, active_version_id on public.story_entities
for each row execute function public.invalidate_stale_story_entity_proposals();

revoke execute on function public.invalidate_stale_story_document_proposals() from public, anon, authenticated;
revoke execute on function public.invalidate_stale_story_entity_proposals() from public, anon, authenticated;

-- Everyday Cloud/Local sync mutates the current working owner in place. If a
-- deleted legacy owner only has releases left, restore it as a fresh working
-- copy rather than editing the immutable release.
create or replace function public.sync_story_document_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_release public.story_document_versions;
  v_knowledge bigint;
  v_next integer;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_document.id is null then
    select * into v_document from public.story_documents
    where project_id = p_project_id and document_type = p_document_type and slug = p_slug for update;
  end if;
  if v_document.id is not null and p_expected_revision is not null
    and v_document.sync_revision <> p_expected_revision then
    raise exception 'SYNC_CONFLICT';
  end if;
  if v_document.id is null then
    insert into public.story_documents(project_id, sync_id, document_type, slug, title, metadata_json)
    values(p_project_id, p_sync_id, p_document_type, p_slug, p_title,
      jsonb_build_object('sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED')))
    returning * into v_document;
  end if;

  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  if v_document.current_active_version_id is not null then
    select * into v_version from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id for update;
  end if;
  if v_version.id is null or v_version.version_kind <> 'WORKING' then
    select * into v_version from public.story_document_versions
    where document_id = v_document.id and version_kind = 'WORKING'
    order by created_at desc, id desc limit 1 for update;
  end if;

  if v_version.id is null then
    select * into v_release from public.story_document_versions
    where document_id = v_document.id and version_kind = 'RELEASE'
    order by version_number desc, created_at desc, id desc limit 1 for update;
    v_next := coalesce(v_release.version_number, 0) + 1;
    insert into public.story_document_versions(
      document_id, version_number, version_kind, status, content_md, content_json,
      base_version_id, knowledge_version, created_by_type, created_by_id, change_summary, reviewed_by, reviewed_at
    ) values (
      v_document.id, v_next, 'WORKING', 'APPROVED', coalesce(p_content_md, ''), p_content_json,
      v_release.id, v_knowledge, 'AUTHOR', p_author_id::text,
      case when v_release.id is null then 'Initial Cloud working copy' else 'Working copy restored from release v' || v_release.version_number end,
      p_author_id, now()
    ) returning * into v_version;
  else
    update public.story_document_versions set
      status = 'APPROVED', content_md = coalesce(p_content_md, ''), content_json = p_content_json,
      knowledge_version = v_knowledge, change_summary = 'Manual Local/Cloud workspace save',
      reviewed_by = p_author_id, reviewed_at = now()
    where id = v_version.id returning * into v_version;
  end if;

  update public.story_documents set document_type = p_document_type, title = p_title,
    current_active_version_id = v_version.id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
      'sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED')),
    sync_deleted_at = null
  where id = v_document.id returning * into v_document;
  return jsonb_build_object('id', v_document.id, 'syncId', v_document.sync_id,
    'revision', v_document.sync_revision, 'versionId', v_version.id,
    'versionNumber', v_version.version_number, 'versionKind', v_version.version_kind);
end;
$$;

create or replace function public.sync_story_entity_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_entity_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_data_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_entity public.story_entities;
  v_version public.story_entity_versions;
  v_release public.story_entity_versions;
  v_knowledge bigint;
  v_next integer;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  select * into v_entity from public.story_entities
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_entity.id is null then
    select * into v_entity from public.story_entities
    where project_id = p_project_id and entity_type = p_entity_type and slug = p_slug for update;
  end if;
  if v_entity.id is not null and p_expected_revision is not null
    and v_entity.sync_revision <> p_expected_revision then
    raise exception 'SYNC_CONFLICT';
  end if;
  if v_entity.id is null then
    insert into public.story_entities(project_id, sync_id, entity_type, canonical_name, slug, metadata_json)
    values(p_project_id, p_sync_id, p_entity_type, p_title, p_slug,
      jsonb_build_object('sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED')))
    returning * into v_entity;
  end if;

  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  if v_entity.active_version_id is not null then
    select * into v_version from public.story_entity_versions
    where id = v_entity.active_version_id and entity_id = v_entity.id for update;
  end if;
  if v_version.id is null or v_version.version_kind <> 'WORKING' then
    select * into v_version from public.story_entity_versions
    where entity_id = v_entity.id and version_kind = 'WORKING'
    order by created_at desc, id desc limit 1 for update;
  end if;

  if v_version.id is null then
    select * into v_release from public.story_entity_versions
    where entity_id = v_entity.id and version_kind = 'RELEASE'
    order by version_number desc, created_at desc, id desc limit 1 for update;
    v_next := coalesce(v_release.version_number, 0) + 1;
    insert into public.story_entity_versions(
      entity_id, version_number, version_kind, status, data_json, content_md,
      base_version_id, knowledge_version, created_by_type, created_by_id, change_summary, reviewed_by, reviewed_at
    ) values (
      v_entity.id, v_next, 'WORKING', 'APPROVED', coalesce(p_data_json, '{}'::jsonb), coalesce(p_content_md, ''),
      v_release.id, v_knowledge, 'AUTHOR', p_author_id::text,
      case when v_release.id is null then 'Initial Cloud working copy' else 'Working copy restored from release v' || v_release.version_number end,
      p_author_id, now()
    ) returning * into v_version;
  else
    update public.story_entity_versions set
      status = 'APPROVED', data_json = coalesce(p_data_json, '{}'::jsonb), content_md = coalesce(p_content_md, ''),
      knowledge_version = v_knowledge, change_summary = 'Manual Local/Cloud workspace save',
      reviewed_by = p_author_id, reviewed_at = now()
    where id = v_version.id returning * into v_version;
  end if;

  update public.story_entities set entity_type = p_entity_type, canonical_name = p_title,
    active_version_id = v_version.id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
      'sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED'))
  where id = v_entity.id returning * into v_entity;
  return jsonb_build_object('id', v_entity.id, 'syncId', v_entity.sync_id,
    'revision', v_entity.sync_revision, 'versionId', v_version.id,
    'versionNumber', v_version.version_number, 'versionKind', v_version.version_kind);
end;
$$;

drop function if exists public.create_story_document_proposal(
  uuid, text, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb
);
create function public.create_story_document_proposal(
  p_project_id uuid, p_document_type text, p_slug text, p_title text,
  p_content_md text, p_content_json jsonb, p_base_version_id uuid,
  p_knowledge_version bigint, p_created_by_id text, p_review_type text,
  p_summary text, p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_active public.story_document_versions;
  v_version public.story_document_versions;
  v_review public.review_items;
  v_next integer;
begin
  insert into public.story_documents(project_id, document_type, slug, title, metadata_json)
  values (p_project_id, p_document_type, p_slug, p_title, '{}'::jsonb)
  on conflict (project_id, document_type, slug) do nothing;

  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = p_document_type and slug = p_slug
  for update;
  if not found then raise exception 'DOCUMENT_NOT_FOUND'; end if;

  if v_document.current_active_version_id is not null then
    select * into v_active from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id
    for update;
  end if;
  if p_base_version_id is distinct from v_document.current_active_version_id then
    raise exception 'STALE_PROPOSAL';
  end if;
  if p_base_version_id is not null
    and p_base_owner_revision is distinct from v_document.sync_revision then
    raise exception 'STALE_PROPOSAL';
  end if;
  v_next := coalesce(
    v_active.version_number,
    (select max(release.version_number) + 1
      from public.story_document_versions release
      where release.document_id = v_document.id
        and release.version_kind = 'RELEASE'),
    1
  );

  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id, change_summary,
    proposal_metadata_json, base_owner_revision
  ) values (
    v_document.id, v_next, 'PROPOSAL', 'PENDING_REVIEW', coalesce(p_content_md, ''),
    p_content_json, p_base_version_id, p_knowledge_version, 'GPT', p_created_by_id,
    p_summary, coalesce(p_metadata_json, '{}'::jsonb),
    coalesce(p_base_owner_revision, v_document.sync_revision)
  ) returning * into v_version;

  insert into public.review_items(
    project_id, target_type, target_id, target_version_id, review_type, status,
    title, summary, created_by_type, created_by_id
  ) values (
    p_project_id, 'DOCUMENT', v_document.id, v_version.id, p_review_type,
    'PENDING_REVIEW', p_title, p_summary, 'GPT', p_created_by_id
  ) returning * into v_review;

  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_version.id,
    'versionNumber', v_version.version_number, 'versionKind', v_version.version_kind,
    'reviewId', v_review.id, 'status', v_version.status
  );
end;
$$;

drop function if exists public.create_story_entity_proposal(
  uuid, text, text, text, jsonb, text, uuid, bigint, text, text, text, jsonb
);
create function public.create_story_entity_proposal(
  p_project_id uuid, p_entity_type text, p_slug text, p_canonical_name text,
  p_data_json jsonb, p_content_md text, p_base_version_id uuid,
  p_knowledge_version bigint, p_created_by_id text, p_review_type text,
  p_summary text, p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_entity public.story_entities;
  v_active public.story_entity_versions;
  v_version public.story_entity_versions;
  v_review public.review_items;
  v_next integer;
begin
  insert into public.story_entities(project_id, entity_type, canonical_name, slug, metadata_json)
  values (p_project_id, p_entity_type, p_canonical_name, p_slug, '{}'::jsonb)
  on conflict (project_id, entity_type, slug) do nothing;

  select * into v_entity from public.story_entities
  where project_id = p_project_id and entity_type = p_entity_type and slug = p_slug
  for update;
  if not found then raise exception 'ENTITY_NOT_FOUND'; end if;

  if v_entity.active_version_id is not null then
    select * into v_active from public.story_entity_versions
    where id = v_entity.active_version_id and entity_id = v_entity.id
    for update;
  end if;
  if p_base_version_id is distinct from v_entity.active_version_id then
    raise exception 'STALE_PROPOSAL';
  end if;
  if p_base_version_id is not null
    and p_base_owner_revision is distinct from v_entity.sync_revision then
    raise exception 'STALE_PROPOSAL';
  end if;
  v_next := coalesce(
    v_active.version_number,
    (select max(release.version_number) + 1
      from public.story_entity_versions release
      where release.entity_id = v_entity.id
        and release.version_kind = 'RELEASE'),
    1
  );

  insert into public.story_entity_versions(
    entity_id, version_number, version_kind, status, data_json, content_md,
    base_version_id, knowledge_version, created_by_type, created_by_id, change_summary,
    proposal_metadata_json, base_owner_revision
  ) values (
    v_entity.id, v_next, 'PROPOSAL', 'PENDING_REVIEW', coalesce(p_data_json, '{}'::jsonb),
    coalesce(p_content_md, ''), p_base_version_id, p_knowledge_version,
    'GPT', p_created_by_id, p_summary, coalesce(p_metadata_json, '{}'::jsonb),
    coalesce(p_base_owner_revision, v_entity.sync_revision)
  ) returning * into v_version;

  insert into public.review_items(
    project_id, target_type, target_id, target_version_id, review_type, status,
    title, summary, created_by_type, created_by_id
  ) values (
    p_project_id, 'ENTITY', v_entity.id, v_version.id, p_review_type,
    'PENDING_REVIEW', p_canonical_name, p_summary, 'GPT', p_created_by_id
  ) returning * into v_review;

  return jsonb_build_object(
    'entityId', v_entity.id, 'versionId', v_version.id,
    'versionNumber', v_version.version_number, 'versionKind', v_version.version_kind,
    'reviewId', v_review.id, 'status', v_version.status
  );
end;
$$;

revoke execute on function public.create_story_document_proposal(
  uuid, text, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_story_entity_proposal(
  uuid, text, text, text, jsonb, text, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_story_document_proposal(
      uuid, text, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.create_story_entity_proposal(
      uuid, text, text, text, jsonb, text, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

create or replace function public.approve_story_review(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_expected_base_version_id uuid default null, p_review_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_doc_version public.story_document_versions;
  v_active_doc public.story_document_versions;
  v_entity public.story_entities;
  v_entity_version public.story_entity_versions;
  v_active_entity public.story_entity_versions;
  v_knowledge bigint;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.status <> 'PENDING_REVIEW' then raise exception 'INVALID_STATUS_TRANSITION'; end if;

  if v_review.target_type = 'DOCUMENT' then
    select * into v_document from public.story_documents
    where id = v_review.target_id and project_id = p_project_id for update;
    select * into v_doc_version from public.story_document_versions
    where id = v_review.target_version_id and document_id = v_document.id for update;
    if v_doc_version.id is null then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
    if v_doc_version.version_kind <> 'PROPOSAL' then raise exception 'INVALID_VERSION_KIND'; end if;
    if p_expected_base_version_id is distinct from v_doc_version.base_version_id then raise exception 'VERSION_CONFLICT'; end if;
    if v_document.current_active_version_id is distinct from v_doc_version.base_version_id then raise exception 'STALE_PROPOSAL'; end if;
    if v_doc_version.base_owner_revision is distinct from v_document.sync_revision then raise exception 'STALE_PROPOSAL'; end if;

    if v_doc_version.base_version_id is null then
      update public.story_document_versions set
        status = 'APPROVED', version_kind = 'WORKING', reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_doc_version.id;
      update public.story_documents set
        title = v_review.title,
        metadata_json = coalesce(metadata_json, '{}'::jsonb) || coalesce(v_doc_version.proposal_metadata_json, '{}'::jsonb),
        current_active_version_id = v_doc_version.id
      where id = v_document.id;
    else
      select * into v_active_doc from public.story_document_versions
      where id = v_document.current_active_version_id and document_id = v_document.id for update;
      update public.story_document_versions set
        status = 'APPROVED', content_md = v_doc_version.content_md,
        content_json = v_doc_version.content_json,
        knowledge_version = v_doc_version.knowledge_version,
        change_summary = coalesce(v_doc_version.change_summary, 'Author-approved proposal'),
        reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_active_doc.id;
      update public.story_document_versions set
        status = 'APPROVED', reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_doc_version.id;
      update public.story_documents set
        title = v_review.title,
        metadata_json = coalesce(metadata_json, '{}'::jsonb) || coalesce(v_doc_version.proposal_metadata_json, '{}'::jsonb)
      where id = v_document.id;
    end if;

  elsif v_review.target_type = 'ENTITY' then
    select * into v_entity from public.story_entities
    where id = v_review.target_id and project_id = p_project_id for update;
    select * into v_entity_version from public.story_entity_versions
    where id = v_review.target_version_id and entity_id = v_entity.id for update;
    if v_entity_version.id is null then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
    if v_entity_version.version_kind <> 'PROPOSAL' then raise exception 'INVALID_VERSION_KIND'; end if;
    if p_expected_base_version_id is distinct from v_entity_version.base_version_id then raise exception 'VERSION_CONFLICT'; end if;
    if v_entity.active_version_id is distinct from v_entity_version.base_version_id then raise exception 'STALE_PROPOSAL'; end if;
    if v_entity_version.base_owner_revision is distinct from v_entity.sync_revision then raise exception 'STALE_PROPOSAL'; end if;

    if v_entity_version.base_version_id is null then
      update public.story_entity_versions set
        status = 'APPROVED', version_kind = 'WORKING', reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_entity_version.id;
      update public.story_entities set
        canonical_name = v_review.title,
        metadata_json = coalesce(metadata_json, '{}'::jsonb) || coalesce(v_entity_version.proposal_metadata_json, '{}'::jsonb),
        active_version_id = v_entity_version.id
      where id = v_entity.id;
    else
      select * into v_active_entity from public.story_entity_versions
      where id = v_entity.active_version_id and entity_id = v_entity.id for update;
      update public.story_entity_versions set
        status = 'APPROVED', data_json = v_entity_version.data_json,
        content_md = v_entity_version.content_md,
        knowledge_version = v_entity_version.knowledge_version,
        change_summary = coalesce(v_entity_version.change_summary, 'Author-approved proposal'),
        reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_active_entity.id;
      update public.story_entity_versions set
        status = 'APPROVED', reviewed_by = p_reviewer_id, reviewed_at = now()
      where id = v_entity_version.id;
      update public.story_entities set
        canonical_name = v_review.title,
        metadata_json = coalesce(metadata_json, '{}'::jsonb) || coalesce(v_entity_version.proposal_metadata_json, '{}'::jsonb)
      where id = v_entity.id;
    end if;

  elsif v_review.target_type = 'IDEA' then
    update public.story_ideas set status = 'ACTIVE'
    where id = v_review.target_id and project_id = p_project_id;
  elsif v_review.target_type = 'MOTIF' then
    update public.story_motifs set status = 'ACTIVE'
    where id = v_review.target_id and (project_id = p_project_id or project_id is null);
  else
    raise exception 'INVALID_REVIEW_TARGET';
  end if;

  update public.review_items set status = 'APPROVED', reviewed_by = p_reviewer_id,
    reviewed_at = now(), review_note = p_review_note where id = v_review.id;
  update public.story_resource_usage set approved_at = now()
  where project_id = p_project_id and approved_at is null and (
    (v_review.target_type = 'DOCUMENT' and artifact_type = 'DOCUMENT_VERSION' and artifact_id = v_review.target_version_id)
    or (v_review.target_type = 'ENTITY' and artifact_type = 'ENTITY_VERSION' and artifact_id = v_review.target_version_id)
    or (v_review.target_type = 'IDEA' and artifact_type = 'IDEA' and artifact_id = v_review.target_id)
  );
  update public.story_motifs motif set usage_count = motif.usage_count + 1, last_used_at = now()
  where motif.id in (
    select usage.resource_id from public.story_resource_usage usage
    where usage.project_id = p_project_id and usage.resource_type = 'MOTIF' and usage.approved_at is not null
      and ((v_review.target_type = 'DOCUMENT' and usage.artifact_type = 'DOCUMENT_VERSION' and usage.artifact_id = v_review.target_version_id)
        or (v_review.target_type = 'ENTITY' and usage.artifact_type = 'ENTITY_VERSION' and usage.artifact_id = v_review.target_version_id)
        or (v_review.target_type = 'IDEA' and usage.artifact_type = 'IDEA' and usage.artifact_id = v_review.target_id))
  );

  v_knowledge := public.issue_story_knowledge_version(p_project_id, 'review:' || v_review.id::text || ':approved');
  insert into public.audit_logs(
    actor_id, action, entity_type, entity_id, metadata, project_id, actor_type,
    actor_external_id, story_target_type, story_target_id, payload_json
  ) values (
    p_reviewer_id, 'story.review.approve', 'story_review', v_review.id,
    jsonb_build_object('knowledgeVersion', v_knowledge), p_project_id, 'AUTHOR',
    p_reviewer_id::text, v_review.target_type, v_review.target_id::text,
    jsonb_build_object('reviewId', v_review.id, 'targetVersionId', v_review.target_version_id, 'knowledgeVersion', v_knowledge)
  );
  return jsonb_build_object(
    'reviewId', v_review.id, 'status', 'APPROVED', 'targetId', v_review.target_id,
    'targetVersionId', v_review.target_version_id,
    'activeVersionId', case when v_review.target_type = 'DOCUMENT' then coalesce(v_active_doc.id, v_doc_version.id) else coalesce(v_active_entity.id, v_entity_version.id) end,
    'knowledgeVersion', v_knowledge
  );
end;
$$;

create or replace function public.create_story_document_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_current public.story_document_versions;
  v_new public.story_document_versions;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_document.id is null then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  if p_expected_revision is not null and v_document.sync_revision <> p_expected_revision then raise exception 'SYNC_CONFLICT'; end if;
  select * into v_current from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id for update;
  if v_current.id is null or v_current.version_kind <> 'WORKING' then raise exception 'WORKING_VERSION_NOT_FOUND'; end if;

  update public.story_document_versions set
    content_md = coalesce(p_content_md, content_md),
    content_json = coalesce(p_content_json, content_json),
    knowledge_version = (select active_knowledge_version from public.projects where id = p_project_id),
    change_summary = 'Author-created release v' || v_current.version_number,
    reviewed_by = p_author_id, reviewed_at = now()
  where id = v_current.id returning * into v_current;
  update public.story_document_versions set version_kind = 'RELEASE', change_summary = coalesce(change_summary, 'Author-created release v' || v_current.version_number)
  where id = v_current.id;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_current.version_number + 1, 'WORKING', 'APPROVED',
    coalesce(p_content_md, v_current.content_md), coalesce(p_content_json, v_current.content_json),
    v_current.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy cloned from release v' || v_current.version_number,
    p_author_id, now()
  ) returning * into v_new;
  update public.story_documents set document_type = p_document_type, title = p_title,
    current_active_version_id = v_new.id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object('sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED')),
    sync_deleted_at = null where id = v_document.id returning * into v_document;
  return jsonb_build_object('id', v_document.id, 'syncId', v_document.sync_id,
    'revision', v_document.sync_revision, 'versionId', v_new.id,
    'versionNumber', v_new.version_number, 'versionKind', v_new.version_kind);
end;
$$;

create or replace function public.create_story_entity_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_entity_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_data_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_entity public.story_entities;
  v_current public.story_entity_versions;
  v_new public.story_entity_versions;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_entity from public.story_entities
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_entity.id is null then raise exception 'ENTITY_NOT_FOUND'; end if;
  if p_expected_revision is not null and v_entity.sync_revision <> p_expected_revision then raise exception 'SYNC_CONFLICT'; end if;
  select * into v_current from public.story_entity_versions
  where id = v_entity.active_version_id and entity_id = v_entity.id for update;
  if v_current.id is null or v_current.version_kind <> 'WORKING' then raise exception 'WORKING_VERSION_NOT_FOUND'; end if;

  update public.story_entity_versions set
    data_json = coalesce(p_data_json, data_json), content_md = coalesce(p_content_md, content_md),
    knowledge_version = (select active_knowledge_version from public.projects where id = p_project_id),
    change_summary = 'Author-created release v' || v_current.version_number,
    reviewed_by = p_author_id, reviewed_at = now()
  where id = v_current.id returning * into v_current;
  update public.story_entity_versions set version_kind = 'RELEASE'
  where id = v_current.id;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_entity_versions(
    entity_id, version_number, version_kind, status, data_json, content_md,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_entity.id, v_current.version_number + 1, 'WORKING', 'APPROVED',
    coalesce(p_data_json, v_current.data_json), coalesce(p_content_md, v_current.content_md),
    v_current.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy cloned from release v' || v_current.version_number,
    p_author_id, now()
  ) returning * into v_new;
  update public.story_entities set entity_type = p_entity_type, canonical_name = p_title,
    active_version_id = v_new.id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object('sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED'))
    where id = v_entity.id returning * into v_entity;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, project_id, actor_type, actor_external_id, story_target_type, story_target_id, payload_json)
  values(p_author_id, 'story.entity.version.upgraded', 'story_entity', v_entity.id, p_project_id, 'AUTHOR', p_author_id::text, 'ENTITY_VERSION', v_new.id::text, jsonb_build_object('versionNumber', v_new.version_number));
  return jsonb_build_object('id', v_entity.id, 'syncId', v_entity.sync_id,
    'revision', v_entity.sync_revision, 'versionId', v_new.id,
    'versionNumber', v_new.version_number, 'versionKind', v_new.version_kind);
end;
$$;

create or replace function public.activate_story_document_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_current public.story_document_versions;
  v_selected public.story_document_versions;
  v_new public.story_document_versions;
  v_next integer;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_document.id is null then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  select * into v_selected from public.story_document_versions
  where id = p_version_id and document_id = v_document.id for update;
  if v_selected.id is null or v_selected.version_kind <> 'RELEASE' then raise exception 'RELEASE_VERSION_NOT_FOUND'; end if;
  select * into v_current from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id for update;
  if v_current.id is null or v_current.version_kind <> 'WORKING' then raise exception 'WORKING_VERSION_NOT_FOUND'; end if;
  update public.story_document_versions set version_kind = 'RELEASE', change_summary = coalesce(change_summary, 'Author-created release v' || v_current.version_number)
  where id = v_current.id;
  v_next := v_current.version_number + 1;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'WORKING', 'APPROVED', v_selected.content_md,
    v_selected.content_json, v_selected.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy forked from release v' || v_selected.version_number, p_author_id, now()
  ) returning * into v_new;
  update public.story_documents set current_active_version_id = v_new.id, sync_deleted_at = null
  where id = v_document.id returning * into v_document;
  perform public.issue_story_knowledge_version(p_project_id, 'document-working-copy-fork');
  return jsonb_build_object(
    'id', v_document.id, 'syncId', v_document.sync_id, 'revision', v_document.sync_revision,
    'versionId', v_new.id, 'versionNumber', v_new.version_number, 'versionKind', v_new.version_kind,
    'contentMd', v_new.content_md, 'contentJson', v_new.content_json
  );
end;
$$;

create or replace function public.activate_story_entity_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_entity public.story_entities;
  v_current public.story_entity_versions;
  v_selected public.story_entity_versions;
  v_new public.story_entity_versions;
  v_next integer;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  select * into v_entity from public.story_entities
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_entity.id is null then raise exception 'ENTITY_NOT_FOUND'; end if;
  select * into v_selected from public.story_entity_versions
  where id = p_version_id and entity_id = v_entity.id for update;
  if v_selected.id is null or v_selected.version_kind <> 'RELEASE' then
    raise exception 'RELEASE_VERSION_NOT_FOUND';
  end if;
  select * into v_current from public.story_entity_versions
  where id = v_entity.active_version_id and entity_id = v_entity.id for update;
  if v_current.id is null or v_current.version_kind <> 'WORKING' then
    raise exception 'WORKING_VERSION_NOT_FOUND';
  end if;
  update public.story_entity_versions set version_kind = 'RELEASE',
    change_summary = coalesce(change_summary, 'Author-created release v' || v_current.version_number)
  where id = v_current.id;
  v_next := v_current.version_number + 1;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_entity_versions(
    entity_id, version_number, version_kind, status, data_json, content_md,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_entity.id, v_next, 'WORKING', 'APPROVED', v_selected.data_json,
    v_selected.content_md, v_selected.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy forked from release v' || v_selected.version_number, p_author_id, now()
  ) returning * into v_new;
  update public.story_entities set active_version_id = v_new.id
  where id = v_entity.id returning * into v_entity;
  perform public.issue_story_knowledge_version(p_project_id, 'entity-working-copy-fork');
  insert into public.audit_logs(
    actor_id, action, entity_type, entity_id, project_id, actor_type,
    actor_external_id, story_target_type, story_target_id, payload_json
  ) values (
    p_author_id, 'story.entity.version.forked', 'story_entity', v_entity.id,
    p_project_id, 'AUTHOR', p_author_id::text, 'ENTITY_VERSION', v_new.id::text,
    jsonb_build_object('versionNumber', v_new.version_number, 'releaseVersionId', v_selected.id)
  );
  return jsonb_build_object(
    'id', v_entity.id, 'syncId', v_entity.sync_id, 'revision', v_entity.sync_revision,
    'versionId', v_new.id, 'versionNumber', v_new.version_number,
    'versionKind', v_new.version_kind, 'dataJson', v_new.data_json, 'contentMd', v_new.content_md
  );
end;
$$;
revoke execute on function public.activate_story_entity_version_from_author(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activate_story_entity_version_from_author(uuid, uuid, uuid, uuid)
      to service_role;
  end if;
end;
$$;

drop function if exists public.activate_story_graph_snapshot(uuid, uuid, uuid);
create function public.activate_story_graph_snapshot(
  p_project_id uuid, p_snapshot_id uuid, p_actor_id uuid,
  p_expected_active_snapshot_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_snapshot public.story_graph_snapshots;
  v_active public.story_graph_snapshots;
  v_node_count integer;
  v_edge_count integer;
begin
  if not public.can_manage_story_project(p_project_id, p_actor_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  perform 1 from public.projects where id = p_project_id for update;
  select * into v_snapshot from public.story_graph_snapshots
  where id = p_snapshot_id and project_id = p_project_id for update;
  if not found then raise exception 'STORY_GRAPH_SNAPSHOT_NOT_FOUND'; end if;
  if v_snapshot.status <> 'UPLOADING' then raise exception 'STORY_GRAPH_SNAPSHOT_NOT_UPLOADING'; end if;
  select * into v_active from public.story_graph_snapshots
  where project_id = p_project_id and status = 'ACTIVE' for update;
  if v_active.id is distinct from p_expected_active_snapshot_id then
    raise exception 'STORY_GRAPH_STALE_SNAPSHOT';
  end if;
  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id = p_snapshot_id;
  select count(*) into v_edge_count from public.story_graph_edges where snapshot_id = p_snapshot_id;
  if v_node_count <> v_snapshot.expected_node_count then raise exception 'STORY_GRAPH_NODE_COUNT_MISMATCH'; end if;
  if v_edge_count <> v_snapshot.expected_edge_count then raise exception 'STORY_GRAPH_EDGE_COUNT_MISMATCH'; end if;

  if v_active.id is not null then
    update public.story_graph_snapshots set
      status = 'SUPERSEDED',
      version_kind = case when v_snapshot.version_number > v_active.version_number then 'RELEASE' else 'SNAPSHOT' end
    where id = v_active.id;
  end if;
  update public.story_graph_snapshots set status = 'ACTIVE', version_kind = 'WORKING', activated_at = now()
  where id = p_snapshot_id returning * into v_snapshot;
  update public.projects set active_story_graph_snapshot_id = p_snapshot_id where id = p_project_id;
  return jsonb_build_object(
    'snapshotId', p_snapshot_id, 'contentHash', v_snapshot.content_hash,
    'nodeCount', v_node_count, 'edgeCount', v_edge_count,
    'versionNumber', v_snapshot.version_number, 'versionKind', v_snapshot.version_kind,
    'status', 'ACTIVE'
  );
end;
$$;

revoke execute on function public.activate_story_graph_snapshot(uuid, uuid, uuid, uuid) from public, anon, authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activate_story_graph_snapshot(uuid, uuid, uuid, uuid) to service_role;
  end if;
end;
$$;

revoke execute on function public.activate_story_document_version_from_author(uuid, uuid, uuid, uuid) from public, anon, authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activate_story_document_version_from_author(uuid, uuid, uuid, uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
