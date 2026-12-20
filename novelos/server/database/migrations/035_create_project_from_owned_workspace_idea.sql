-- An author can promote only their own workspace idea into a Cloud project.
-- Project creation, provenance copy, and the source idea link commit atomically.

create or replace function public.create_project_from_workspace_idea(
  p_idea_id bigint,
  p_owner_user_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  idea_row public.global_workspace_ideas%rowtype;
  new_project_id uuid;
begin
  if not exists (
    select 1 from public.app_users
    where id = p_owner_user_id
      and status = 'active'
      and role in ('editor', 'admin')
  ) then
    raise exception 'WORKSPACE_IDEA_AUTHOR_INVALID';
  end if;

  select * into idea_row
  from public.global_workspace_ideas
  where id = p_idea_id
    and created_by_user_id = p_owner_user_id
    and is_archived = false
  for update;
  if not found then
    raise exception 'WORKSPACE_IDEA_NOT_FOUND';
  end if;
  if idea_row.created_project_ref is not null then
    raise exception 'WORKSPACE_IDEA_ALREADY_LINKED';
  end if;

  insert into public.projects (owner_user_id, name, slug, status)
  values (
    p_owner_user_id,
    idea_row.title,
    'workspace-idea-' || p_idea_id::text || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8),
    'ACTIVE'
  )
  returning id into new_project_id;

  insert into public.story_ideas (
    project_id, source_key, title, summary, content_md, status, priority,
    origin, created_by_type, created_by_id, source_ref, metadata_json
  ) values (
    new_project_id,
    'workspace-idea:' || p_idea_id::text,
    idea_row.title,
    idea_row.summary,
    '# ' || idea_row.title || E'\n\n## Tóm tắt\n\n' || idea_row.summary ||
      E'\n\n## Giá trị truyện\n\n' || idea_row.story_value ||
      E'\n\n## Ràng buộc\n\n' || idea_row.constraints ||
      E'\n\n## Ghi chú\n\n' || idea_row.notes,
    'INBOX',
    idea_row.priority,
    'WORKSPACE_IDEA',
    'AUTHOR',
    p_owner_user_id::text,
    'workspace-idea:' || p_idea_id::text,
    jsonb_build_object('workspaceIdeaId', 'WIDEA-' || lpad(p_idea_id::text, 4, '0'))
  );

  update public.global_workspace_ideas
  set created_project_ref = new_project_id::text,
      updated_by_user_id = p_owner_user_id,
      updated_at = now()
  where id = p_idea_id;

  return new_project_id;
end;
$$;

revoke execute on function public.create_project_from_workspace_idea(bigint, uuid)
from public, anon, authenticated;
grant execute on function public.create_project_from_workspace_idea(bigint, uuid)
to service_role;
