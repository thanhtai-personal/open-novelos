-- Versioned skill mutation for authenticated NovelOS admins.
-- The HTTP service verifies the admin actor before calling this service-role RPC.

create or replace function public.create_admin_skill_version(
  p_skill_id uuid,
  p_expected_version integer,
  p_project_id uuid,
  p_slug text,
  p_name text,
  p_description text,
  p_instruction_md text,
  p_category text,
  p_tags text[],
  p_retrieval_json jsonb,
  p_source_ref text,
  p_source_hash text,
  p_actor_id uuid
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
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or p_source_ref <> ('skills/' || p_slug || '/SKILL.md')
    or p_retrieval_json->>'name' is distinct from p_slug
    or jsonb_typeof(p_retrieval_json->'indexing') is distinct from 'object' then
    raise exception 'INVALID_SKILL_BUNDLE';
  end if;

  if not exists (
    select 1 from public.app_users
    where id = p_actor_id and role = 'admin' and status = 'active'
  ) then
    raise exception 'ADMIN_ACCESS_DENIED';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(coalesce(p_project_id::text, 'system') || ':' || p_slug, 0)
  );

  if p_skill_id is null then
    if p_expected_version <> 0 then
      raise exception 'SKILL_VERSION_CONFLICT';
    end if;
    if exists (
      select 1 from public.story_skills
      where project_id is not distinct from p_project_id and slug = p_slug
    ) then
      raise exception 'SKILL_NAME_CONFLICT';
    end if;

    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, source_ref, source_hash,
      created_by_type, created_by_user_id, promotion_status
    ) values (
      p_project_id, p_slug, p_name, p_description, 'STORY', p_category,
      'ACTIVE', 1, p_instruction_md, p_retrieval_json, p_tags, p_source_ref,
      p_source_hash, 'USER', p_actor_id, 'NOT_REQUESTED'
    ) returning * into v_created;
  else
    select * into v_current
    from public.story_skills
    where id = p_skill_id and status = 'ACTIVE'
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
    if v_current.project_id is distinct from p_project_id then
      raise exception 'SKILL_SCOPE_DENIED';
    end if;

    insert into public.story_skills (
      project_id, slug, name, description, domain, category, status, version,
      instruction_md, retrieval_json, tags, priority, source_ref, source_hash,
      created_by_type, created_by_user_id, promotion_status, sync_id,
      sync_revision
    ) values (
      v_current.project_id, p_slug, p_name, p_description, 'STORY', p_category,
      'DRAFT', v_current.version + 1, p_instruction_md, p_retrieval_json,
      p_tags, v_current.priority, p_source_ref, p_source_hash, 'USER',
      p_actor_id, 'NOT_REQUESTED', v_current.sync_id, v_current.sync_revision
    ) returning * into v_created;

    update public.story_skills set status = 'DEPRECATED' where id = v_current.id;
    update public.story_skills
    set status = 'ACTIVE', sync_deleted_at = null
    where id = v_created.id
    returning * into v_created;
  end if;

  return to_jsonb(v_created);
end;
$$;

revoke execute on function public.create_admin_skill_version(
  uuid, integer, uuid, text, text, text, text, text, text[], jsonb, text, text, uuid
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_admin_skill_version(
      uuid, integer, uuid, text, text, text, text, text, text[], jsonb, text, text, uuid
    ) to service_role;
  end if;
end;
$$;
