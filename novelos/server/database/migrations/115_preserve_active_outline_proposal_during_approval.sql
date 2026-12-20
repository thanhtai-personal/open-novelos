-- During delegated approval of a WORKING outline, its active content is
-- copied from the proposal before review.status switches to APPROVED.
-- This increments the document sync revision. Treating that exact in-flight
-- proposal as stale invalidates its refinement edges and blocks approval.
--
-- Keep all genuine version-change invalidation. Exempt only the matching
-- proposal being promoted within an AI delegated approval transaction.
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
    and proposal.base_owner_revision is distinct from new.sync_revision
    and not (
      current_setting('novelos.approval_actor', true) = 'AI_DELEGATED'
      and new.current_active_version_id is not distinct from old.current_active_version_id
      and proposal.base_owner_revision is not distinct from old.sync_revision
      and exists (
        select 1
        from public.story_document_versions working
        where working.id = new.current_active_version_id
          and working.document_id = new.id
          and working.version_kind = 'WORKING'
          and working.content_md is not distinct from proposal.content_md
          and working.content_json is not distinct from proposal.content_json
      )
    );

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
