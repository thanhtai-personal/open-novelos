-- Only the CURRENT, APPROVED working owner can use style-only exemption.
-- Structural edits still bump sync_revision and invalidate dependent edges.
create or replace function public.bump_owner_revision_for_working_document_content()
returns trigger language plpgsql security definer set search_path=''
as $$
declare d public.story_documents%rowtype;
begin
 if new.version_kind<>'WORKING' or
    (new.content_md is not distinct from old.content_md
     and new.content_json is not distinct from old.content_json) then
   return new;
 end if;
 select * into d from public.story_documents
  where id=new.document_id and current_active_version_id=new.id
    and sync_deleted_at is null;
 if d.id is not null and new.status='APPROVED' and old.status='APPROVED'
    and public.is_outline_style_only_change(
      d.document_type,old.content_json,new.content_json)
    and public.is_active_outline_style_review(
      new.document_id,new.id,new.content_md,new.content_json) then
   return new;
 end if;
 update public.story_documents set sync_revision=sync_revision+1,updated_at=now()
  where id=new.document_id and current_active_version_id=new.id;
 return new;
end;
$$;
