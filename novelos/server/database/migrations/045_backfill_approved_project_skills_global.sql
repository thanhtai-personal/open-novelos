-- Backfill project skills approved before global promotion moved project_id to NULL.
--
-- Global story skills are represented by project_id IS NULL. The unique constraint on
-- (project_id, slug, version) uses NULLS NOT DISTINCT, so blindly clearing project_id
-- could collide with an existing global skill or another approved project copy.
-- Keep the existing global row in that case and archive the project copy instead.

do $$
declare
  v_skill public.story_skills%rowtype;
  v_global public.story_skills%rowtype;
begin
  for v_skill in
    select *
    from public.story_skills
    where project_id is not null
      and promotion_status = 'APPROVED_FOR_SYSTEM'
      and status <> 'ARCHIVED'
    order by promoted_from_skill_id nulls last, updated_at, id
    for update
  loop
    select * into v_global
    from public.story_skills
    where project_id is null
      and slug = v_skill.slug
      and version = v_skill.version
    limit 1;

    if found then
      update public.story_skills
      set status = 'ARCHIVED',
          sync_deleted_at = coalesce(sync_deleted_at, now())
      where id = v_skill.id;
    else
      update public.story_skills
      set project_id = null,
          created_by_type = 'ADMIN_PROMOTION',
          promoted_from_skill_id = coalesce(promoted_from_skill_id, v_skill.id),
          sync_deleted_at = null
      where id = v_skill.id;
    end if;
  end loop;
end;
$$;

-- Guard the invariant introduced by the promotion workflow: an approved active skill
-- must no longer belong to a project. NOT VALID avoids rejecting unrelated historical
-- rows; the backfill above makes existing approved/non-archived rows compliant.
alter table public.story_skills
  drop constraint if exists story_skills_approved_scope_check;
alter table public.story_skills
  add constraint story_skills_approved_scope_check
  check (
    promotion_status <> 'APPROVED_FOR_SYSTEM'
    or status = 'ARCHIVED'
    or project_id is null
  ) not valid;

alter table public.story_skills
  validate constraint story_skills_approved_scope_check;
