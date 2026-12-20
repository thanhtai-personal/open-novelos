-- Add an author-managed EDIT branch without changing existing chapter rows.
-- Legacy APPROVED and author WORKING versions remain available for gradual
-- compatibility migration. PUBLIC content stays immutable after publication.

alter table public.story_document_versions
  drop constraint if exists story_document_versions_version_kind_check;
alter table public.story_document_versions
  add constraint story_document_versions_version_kind_check
  check (version_kind in (
    'WORKING', 'RELEASE', 'PROPOSAL', 'SNAPSHOT',
    'RAW', 'APPROVED', 'EDIT', 'PUBLIC'
  ));

alter table public.story_document_versions
  add column if not exists updated_at timestamptz;

alter table public.story_documents
  add column if not exists current_edit_version_id uuid;
alter table public.story_documents
  drop constraint if exists story_documents_current_edit_version_id_fkey;
alter table public.story_documents
  add constraint story_documents_current_edit_version_id_fkey
  foreign key (current_edit_version_id)
  references public.story_document_versions(id) on delete set null;

create index if not exists idx_story_document_versions_chapter_edit_history
  on public.story_document_versions(document_id, version_number desc)
  where version_kind = 'EDIT';

create or replace function public.guard_chapter_branch_pointers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.document_type <> 'CHAPTER' and (
    new.current_raw_version_id is not null
    or new.current_approved_version_id is not null
    or new.current_edit_version_id is not null
    or new.current_public_version_id is not null
  ) then
    raise exception 'CHAPTER_BRANCH_POINTER_DOCUMENT_TYPE_MISMATCH';
  end if;
  if new.current_raw_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_raw_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'RAW'
  ) then raise exception 'CHAPTER_RAW_POINTER_INVALID'; end if;
  if new.current_approved_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_approved_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'APPROVED'
  ) then raise exception 'CHAPTER_APPROVED_POINTER_INVALID'; end if;
  if new.current_edit_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_edit_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'EDIT'
  ) then raise exception 'CHAPTER_EDIT_POINTER_INVALID'; end if;
  if new.current_public_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_public_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'PUBLIC'
  ) then raise exception 'CHAPTER_PUBLIC_POINTER_INVALID'; end if;
  return new;
end;
$$;

create or replace function public.guard_public_chapter_snapshot_content()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.version_kind = 'PUBLIC' and (
    (to_jsonb(new) - 'status') is distinct from
      (to_jsonb(old) - 'status')
    or new.status not in ('PUBLISHED', 'SUPERSEDED')
  ) then
    raise exception 'PUBLIC_CHAPTER_SNAPSHOT_IMMUTABLE';
  end if;
  if new.version_kind = 'EDIT' and (
    new.content_md is distinct from old.content_md
    or new.content_json is distinct from old.content_json
  ) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists guard_public_chapter_snapshot_content
  on public.story_document_versions;
create trigger guard_public_chapter_snapshot_content
before update on public.story_document_versions
for each row execute function public.guard_public_chapter_snapshot_content();

revoke execute on function public.guard_chapter_branch_pointers()
  from public, anon, authenticated;
revoke execute on function public.guard_public_chapter_snapshot_content()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
