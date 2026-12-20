-- Prose polish on active approved outlines does not change the dependencies
-- consumed by descendant L2–L7 outlines or existing chapter maps.
create or replace function public.invalidate_story_workflow_from_document_version()
returns trigger language plpgsql security definer set search_path='public'
as $$
declare d public.story_documents%rowtype;
begin
 select * into d from public.story_documents
  where id=new.document_id and current_active_version_id=new.id;
 if d.id is null then return new; end if;
 if d.sync_deleted_at is null
    and new.version_kind='WORKING' and old.version_kind='WORKING'
    and new.status='APPROVED' and old.status='APPROVED'
    and public.is_outline_style_only_change(
      d.document_type,old.content_json,new.content_json)
    and public.is_active_outline_style_review(
      new.document_id,new.id,new.content_md,new.content_json) then
    return new;
 end if;
 perform public.invalidate_story_workflow_from_document_row(d);
 return new;
end;
$$;
