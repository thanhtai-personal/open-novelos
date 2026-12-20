-- Close the story-resource feedback loop without changing craft/canon authority.

alter table public.story_motifs
  add column if not exists repetition_family text;

alter table public.story_resource_usage
  add column if not exists review_outcome text
    check (review_outcome in ('APPROVED','REJECTED')),
  add column if not exists reviewed_at timestamptz;

update public.story_resource_usage
set review_outcome = 'APPROVED',
    reviewed_at = coalesce(reviewed_at, approved_at)
where approved_at is not null
  and review_outcome is null;

update public.story_resource_usage usage
set review_outcome = 'REJECTED',
    reviewed_at = coalesce(usage.reviewed_at, review.reviewed_at, now())
from public.review_items review
where usage.project_id = review.project_id
  and review.status = 'REJECTED'
  and usage.review_outcome is null
  and (
    (review.target_type = 'DOCUMENT'
      and usage.artifact_type = 'DOCUMENT_VERSION'
      and usage.artifact_id = review.target_version_id)
    or
    (review.target_type = 'ENTITY'
      and usage.artifact_type = 'ENTITY_VERSION'
      and usage.artifact_id = review.target_version_id)
    or
    (review.target_type = 'IDEA'
      and usage.artifact_type = 'IDEA'
      and usage.artifact_id = review.target_id)
  );

create index if not exists idx_story_resource_usage_feedback
  on public.story_resource_usage(
    project_id,
    resource_type,
    resource_id,
    review_outcome,
    reviewed_at desc
  );

create or replace function public.track_story_resource_review_outcome()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status not in ('APPROVED', 'REJECTED') then
    return new;
  end if;

  update public.story_resource_usage usage
  set review_outcome = new.status,
      reviewed_at = coalesce(new.reviewed_at, now()),
      approved_at = case
        when new.status = 'APPROVED'
          then coalesce(usage.approved_at, new.reviewed_at, now())
        else null
      end
  where usage.project_id = new.project_id
    and (
      (new.target_type = 'DOCUMENT'
        and usage.artifact_type = 'DOCUMENT_VERSION'
        and usage.artifact_id = new.target_version_id)
      or
      (new.target_type = 'ENTITY'
        and usage.artifact_type = 'ENTITY_VERSION'
        and usage.artifact_id = new.target_version_id)
      or
      (new.target_type = 'IDEA'
        and usage.artifact_type = 'IDEA'
        and usage.artifact_id = new.target_id)
    );

  return new;
end;
$$;

drop trigger if exists track_story_resource_review_outcome
  on public.review_items;
create trigger track_story_resource_review_outcome
after update of status on public.review_items
for each row
when (
  old.status is distinct from new.status
  and new.status in ('APPROVED', 'REJECTED')
)
execute function public.track_story_resource_review_outcome();

alter table public.story_resource_usage enable row level security;

revoke execute on function public.track_story_resource_review_outcome()
from public, anon, authenticated;
