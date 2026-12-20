-- Secure, versioned project-skill management for GPT credentials.

alter table public.gpt_access_credentials
  add column if not exists allow_project_skill_write boolean not null default false;

alter table public.story_skills
  add column if not exists retrieval_json jsonb not null default '{}'::jsonb,
  add column if not exists created_by_type text not null default 'SYNC',
  add column if not exists created_by_user_id uuid references public.app_users(id),
  add column if not exists created_by_gpt_credential_id uuid references public.gpt_access_credentials(id),
  add column if not exists promotion_status text not null default 'NOT_REQUESTED',
  add column if not exists promotion_reviewed_by_user_id uuid references public.app_users(id),
  add column if not exists promotion_reviewed_at timestamptz,
  add column if not exists promoted_from_skill_id uuid references public.story_skills(id),
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists sync_deleted_at timestamptz,
  add column if not exists sync_content_md text;

update public.story_skills set sync_id = gen_random_uuid() where sync_id is null;
alter table public.story_skills alter column sync_id set not null;

alter table public.story_skills
  drop constraint if exists story_skills_created_by_type_check;
alter table public.story_skills
  add constraint story_skills_created_by_type_check
  check (created_by_type in ('SYNC', 'USER', 'GPT', 'ADMIN_PROMOTION'));

alter table public.story_skills
  drop constraint if exists story_skills_promotion_status_check;
alter table public.story_skills
  add constraint story_skills_promotion_status_check
  check (promotion_status in (
    'NOT_REQUESTED', 'CANDIDATE', 'APPROVED_FOR_SYSTEM', 'REJECTED'
  ));

alter table public.story_skills
  drop constraint if exists story_skills_gpt_creator_check;
alter table public.story_skills
  add constraint story_skills_gpt_creator_check
  check (
    created_by_type <> 'GPT'
    or (
      project_id is not null
      and created_by_user_id is not null
      and created_by_gpt_credential_id is not null
    )
  );

alter table public.story_skills
  drop constraint if exists story_skills_retrieval_object_check;
alter table public.story_skills
  add constraint story_skills_retrieval_object_check
  check (jsonb_typeof(retrieval_json) = 'object');

create index if not exists idx_story_skills_project_catalog
  on public.story_skills(project_id, status, category, priority desc);
create index if not exists idx_story_skills_promotion_review
  on public.story_skills(project_id, promotion_status, updated_at desc);
create index if not exists idx_story_skills_tags
  on public.story_skills using gin(tags);
create unique index if not exists idx_story_skills_active_project_sync
  on public.story_skills(project_id, sync_id)
  where project_id is not null and status = 'ACTIVE';

drop trigger if exists bump_story_skills_sync_revision on public.story_skills;
create trigger bump_story_skills_sync_revision
before update on public.story_skills
for each row execute function public.bump_story_sync_revision();

comment on column public.gpt_access_credentials.allow_project_skill_write is
  'Explicit opt-in permission to create/version/archive skills in the credential project only.';
comment on column public.story_skills.retrieval_json is
  'Bounded skill.index.json-compatible metadata used for catalog ranking before body hydration.';

create or replace function public.create_project_skill_version(
  p_project_id uuid,
  p_skill_id uuid,
  p_expected_version integer,
  p_slug text,
  p_name text,
  p_description text,
  p_instruction_md text,
  p_category text,
  p_tags text[],
  p_retrieval_json jsonb,
  p_source_ref text,
  p_source_hash text,
  p_user_id uuid,
  p_credential_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current public.story_skills%rowtype;
  v_created public.story_skills%rowtype;
begin
  if p_project_id is null then
    raise exception 'SKILL_SCOPE_DENIED';
  end if;
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_source_ref <> ('skills/' || p_slug || '/SKILL.md')
    or p_retrieval_json->>'name' is distinct from p_slug
    or jsonb_typeof(p_retrieval_json->'indexing') is distinct from 'object' then
    raise exception 'INVALID_SKILL_BUNDLE';
  end if;
  if not exists (
    select 1 from public.gpt_access_credentials
    where id = p_credential_id
      and user_id = p_user_id
      and project_id = p_project_id
      and allow_project_skill_write = true
      and revoked_at is null
      and expires_at > now()
  ) then
    raise exception 'SKILL_WRITE_DENIED';
  end if;

  -- Serialize create/version operations for the same project slug.
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text || ':' || p_slug, 0));

  if p_skill_id is null then
    if p_expected_version <> 0 then
      raise exception 'SKILL_VERSION_CONFLICT';
    end if;
    if exists (
      select 1 from public.story_skills
      where project_id = p_project_id and slug = p_slug
    ) then
      raise exception 'SKILL_NAME_CONFLICT';
    end if;

    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, source_ref, source_hash,
      created_by_type, created_by_user_id, created_by_gpt_credential_id
    ) values (
      p_project_id, p_slug, p_name, p_description, 'STORY', p_category,
      'ACTIVE', 1, p_instruction_md, p_retrieval_json, p_tags, p_source_ref,
      p_source_hash, 'GPT', p_user_id, p_credential_id
    ) returning * into v_created;
  else
    select * into v_current
    from public.story_skills
    where id = p_skill_id
      and project_id = p_project_id
      and status = 'ACTIVE'
    for update;
    if not found then
      raise exception 'SKILL_NOT_FOUND';
    end if;
    if v_current.version <> p_expected_version then
      raise exception 'SKILL_VERSION_CONFLICT';
    end if;
    if v_current.slug <> p_slug then
      raise exception 'SKILL_NAME_CONFLICT';
    end if;

    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, priority, source_ref, source_hash,
      created_by_type, created_by_user_id, created_by_gpt_credential_id,
      promotion_status, sync_id, sync_revision
    ) values (
      p_project_id, p_slug, p_name, p_description, 'STORY', p_category,
      'DRAFT', v_current.version + 1, p_instruction_md, p_retrieval_json,
      p_tags, v_current.priority, p_source_ref, p_source_hash, 'GPT', p_user_id,
      p_credential_id, 'NOT_REQUESTED', v_current.sync_id,
      v_current.sync_revision
    ) returning * into v_created;

    update public.story_skills
    set status = 'DEPRECATED'
    where id = v_current.id and project_id = p_project_id;
    update public.story_skills
    set status = 'ACTIVE'
    where id = v_created.id and project_id = p_project_id
    returning * into v_created;
  end if;

  return to_jsonb(v_created);
end;
$$;

create or replace function public.sync_project_skill_from_author(
  p_project_id uuid,
  p_author_id uuid,
  p_sync_id uuid,
  p_expected_revision bigint,
  p_slug text,
  p_description text,
  p_instruction_md text,
  p_sync_content_md text,
  p_category text,
  p_tags text[],
  p_retrieval_json jsonb,
  p_source_ref text,
  p_source_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_current public.story_skills%rowtype;
  v_created public.story_skills%rowtype;
  v_adopted boolean := false;
begin
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_author_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  if p_source_ref !~ '^skills/[a-z0-9]+(-[a-z0-9]+)*/SKILL[.]md$'
    or p_source_ref <> ('skills/' || p_slug || '/SKILL.md')
    or p_retrieval_json->>'name' is distinct from p_slug
    or jsonb_typeof(p_retrieval_json->'indexing') is distinct from 'object' then
    raise exception 'INVALID_SKILL_BUNDLE';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text || ':' || p_slug, 0));
  select * into v_current from public.story_skills
  where project_id = p_project_id and sync_id = p_sync_id and status = 'ACTIVE'
  order by version desc limit 1 for update;

  if not found and p_expected_revision is null then
    select * into v_current from public.story_skills
    where project_id = p_project_id and slug = p_slug
      and status = 'ACTIVE' and created_by_type = 'SYNC'
    order by version desc limit 1 for update;
    v_adopted := found;
  end if;

  if v_current.id is not null then
    if not v_adopted and (
      p_expected_revision is null or v_current.sync_revision <> p_expected_revision
    ) then
      raise exception 'SYNC_CONFLICT';
    end if;
    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, priority, source_ref, source_hash,
      created_by_type, created_by_user_id, promotion_status, sync_id,
      sync_revision, sync_content_md
    ) values (
      p_project_id, p_slug, p_slug, p_description, 'STORY', p_category,
      'DRAFT', v_current.version + 1, p_instruction_md, p_retrieval_json,
      p_tags, v_current.priority, p_source_ref, p_source_hash, 'USER',
      p_author_id, 'NOT_REQUESTED', p_sync_id,
      v_current.sync_revision, p_sync_content_md
    ) returning * into v_created;
    update public.story_skills set status = 'DEPRECATED'
    where id = v_current.id and project_id = p_project_id;
    update public.story_skills set status = 'ACTIVE', sync_deleted_at = null
    where id = v_created.id and project_id = p_project_id
    returning * into v_created;
  else
    if p_expected_revision is not null then raise exception 'SYNC_CONFLICT'; end if;
    if exists (select 1 from public.story_skills where project_id = p_project_id and slug = p_slug) then
      raise exception 'SKILL_NAME_CONFLICT';
    end if;
    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, source_ref, source_hash,
      created_by_type, created_by_user_id, sync_id, sync_content_md
    ) values (
      p_project_id, p_slug, p_slug, p_description, 'STORY', p_category,
      'ACTIVE', 1, p_instruction_md, p_retrieval_json, p_tags, p_source_ref,
      p_source_hash, 'USER', p_author_id, p_sync_id, p_sync_content_md
    ) returning * into v_created;
  end if;

  return jsonb_build_object(
    'id', v_created.id, 'syncId', v_created.sync_id,
    'revision', v_created.sync_revision, 'versionId', v_created.id,
    'versionNumber', v_created.version
  );
end;
$$;

revoke execute on function public.create_project_skill_version(
  uuid, uuid, integer, text, text, text, text, text, text[], jsonb,
  text, text, uuid, uuid
) from public, anon, authenticated;
revoke execute on function public.sync_project_skill_from_author(
  uuid, uuid, uuid, bigint, text, text, text, text, text, text[], jsonb,
  text, text
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_project_skill_version(
      uuid, uuid, integer, text, text, text, text, text, text[], jsonb,
      text, text, uuid, uuid
    ) to service_role;
    grant execute on function public.sync_project_skill_from_author(
      uuid, uuid, uuid, bigint, text, text, text, text, text, text[], jsonb,
      text, text
    ) to service_role;
  end if;
end;
$$;
