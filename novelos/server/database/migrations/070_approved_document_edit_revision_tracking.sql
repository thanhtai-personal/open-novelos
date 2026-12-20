-- Keep owner revisions stable for no-op row updates (touch_updated_at runs for
-- every UPDATE), while still advancing them when the active WORKING version's
-- actual content changes in the child version table.
create or replace function public.bump_story_sync_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'sync_revision' - 'updated_at') is distinct from
     (to_jsonb(old) - 'sync_revision' - 'updated_at') then
    new.sync_revision := old.sync_revision + 1;
  elsif new.sync_revision > old.sync_revision then
    -- Child-version triggers explicitly signal a real active-content change.
    new.sync_revision := old.sync_revision + 1;
  else
    new.sync_revision := old.sync_revision;
  end if;
  return new;
end;
$$;

create or replace function public.bump_owner_revision_for_working_document_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.version_kind <> 'WORKING'
     or (new.content_md is not distinct from old.content_md
         and new.content_json is not distinct from old.content_json) then
    return new;
  end if;

  update public.story_documents
  set sync_revision = sync_revision + 1,
      updated_at = now()
  where id = new.document_id
    and current_active_version_id = new.id;

  return new;
end;
$$;

create or replace function public.bump_owner_revision_for_working_entity_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.version_kind <> 'WORKING'
     or (new.content_md is not distinct from old.content_md
         and new.data_json is not distinct from old.data_json) then
    return new;
  end if;

  update public.story_entities
  set sync_revision = sync_revision + 1,
      updated_at = now()
  where id = new.entity_id
    and active_version_id = new.id;

  return new;
end;
$$;

drop trigger if exists bump_story_document_working_content_revision
  on public.story_document_versions;
create trigger bump_story_document_working_content_revision
after update of content_md, content_json on public.story_document_versions
for each row execute function public.bump_owner_revision_for_working_document_content();

drop trigger if exists bump_story_entity_working_content_revision
  on public.story_entity_versions;
create trigger bump_story_entity_working_content_revision
after update of content_md, data_json on public.story_entity_versions
for each row execute function public.bump_owner_revision_for_working_entity_content();

revoke execute on function public.bump_owner_revision_for_working_document_content()
  from public, anon, authenticated;
revoke execute on function public.bump_owner_revision_for_working_entity_content()
  from public, anon, authenticated;
