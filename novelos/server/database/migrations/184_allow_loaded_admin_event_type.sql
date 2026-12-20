-- Allow the LOADED_ADMIN event type in story_resource_events.
-- The usageCount fix records ADMIN-purpose skill loads (purpose=ADMIN, for
-- statistics, audit, or skill editing) as LOADED_ADMIN events, but migration
-- 018's check constraint did not include that type, so every purpose=ADMIN
-- getStorySkill failed with a check-constraint violation. LOADED_ADMIN is
-- telemetry only and is never counted toward usageCount.
begin;

alter table public.story_resource_events
  drop constraint if exists story_resource_events_event_type_check;

alter table public.story_resource_events
  add constraint story_resource_events_event_type_check
  check (event_type in (
    'RETRIEVED',
    'RECOMMENDED',
    'SELECTED',
    'LOADED',
    'LOADED_ADMIN',
    'APPLIED',
    'APPROVED',
    'REJECTED',
    'POSITIVE_FEEDBACK',
    'NEGATIVE_FEEDBACK'
  ));

commit;
