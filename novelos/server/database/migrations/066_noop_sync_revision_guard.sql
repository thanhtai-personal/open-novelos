-- Sync procedures may issue UPDATE for records whose content is unchanged.
-- Such no-op writes must not advance the optimistic owner revision, otherwise
-- they incorrectly stale pending proposals and make review approval conflict.
create or replace function public.bump_story_sync_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (to_jsonb(new) - 'sync_revision') is not distinct from
     (to_jsonb(old) - 'sync_revision') then
    new.sync_revision := old.sync_revision;
  else
    new.sync_revision := old.sync_revision + 1;
  end if;
  return new;
end;
$$;
