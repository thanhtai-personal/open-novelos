-- 1) Resource sync upserts styles and motifs with
--    ON CONFLICT (owner_user_id, project_id, source_key). Postgres needs a
--    unique index on exactly those columns. Each table is already unique on
--    (project_id, source_key) NULLS NOT DISTINCT, so this wider index cannot
--    fail on existing data; it only makes the conflict target valid.
create unique index if not exists idx_story_styles_sync_conflict_key
  on public.story_styles(owner_user_id, project_id, source_key) nulls not distinct;

create unique index if not exists idx_story_motifs_sync_conflict_key
  on public.story_motifs(owner_user_id, project_id, source_key) nulls not distinct;

-- 2) Project prose samples under writing-profile/examples/ are scene craft
--    references (SCENE_DESCRIPTION), never a selectable primary voice.
--    Rows synced before that classification existed kept STYLE_PROFILE and
--    are skipped by later syncs because their file hash did not change.
--    Reclassify them, make sure none stays selected as the active voice, and
--    clear source_hash so the next project sync rewrites their taxonomy,
--    index terms and facets.
update public.story_styles
set resource_kind = 'SCENE_DESCRIPTION',
    metadata_json = jsonb_set(
      coalesce(metadata_json, '{}'::jsonb),
      '{activeForProject}',
      'false'::jsonb,
      true
    ),
    source_hash = null
where project_id is not null
  and resource_kind = 'STYLE_PROFILE'
  and source_ref like 'writing-profile/examples/%';
