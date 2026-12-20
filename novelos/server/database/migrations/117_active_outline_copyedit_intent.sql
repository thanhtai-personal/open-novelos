-- No automatic "style-only" inference from a changed summary. The
-- approval must match a pending, explicitly Vietnamese-prose review exactly.
-- Other updates (including different story substance in a summary) remain
-- subject to normal owner-revision and downstream-staleness protections.
create or replace function public.is_active_outline_style_review(
 d_id uuid, v_id uuid, new_md text, new_json jsonb
) returns boolean language sql stable security definer set search_path=''
as $$
 select exists(
  select 1 from public.story_document_versions proposal
  join public.review_items review on review.target_version_id=proposal.id
  where proposal.document_id=d_id and proposal.version_kind='PROPOSAL'
    and proposal.status='PENDING_REVIEW' and review.status='PENDING_REVIEW'
    and proposal.base_version_id=v_id
    and proposal.content_md=new_md and proposal.content_json=new_json
    and lower(review.summary) ~ 'vietnamese[- ]native[- ]prose'
 );
$$;

revoke execute on function public.is_active_outline_style_review(uuid, uuid, text, jsonb)
  from public, anon, authenticated;
