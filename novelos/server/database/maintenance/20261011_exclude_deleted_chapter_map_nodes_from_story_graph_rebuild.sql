-- Planned chapter nodes are a projection of the CURRENT CHAPTER_OUTLINE,
-- not independent authored chapters. Deleting a chapter-map owner must remove
-- its projection on the next rebuild. Keep older snapshots as history.
--
-- The original graph rebuild retained all non-owner semantic/runtime nodes
-- except a short source list. The reconciliation function marks planned
-- chapter nodes as 'cloud-current-chapter-outline', which was missing there.
-- Consequently stale CHAPTER-0001.. nodes survived indefinitely without
-- their deleted outline sources or meaningful edges.
--
-- Patch the exact existing Cloud function rather than replaying an old CREATE
-- FUNCTION migration: the live definition also contains later graph upgrades.
do $migration$
declare
  v_definition text;
  v_existing text := $needle$'cloud-current-record', 'cloud-library-resource', 'cloud-outline-current'$needle$;
  v_corrected text := $needle$'cloud-current-record', 'cloud-library-resource', 'cloud-outline-current', 'cloud-current-chapter-outline'$needle$;
begin
  select pg_get_functiondef(
    'public.rebuild_story_graph_from_cloud(uuid,uuid)'::regprocedure
  ) into v_definition;

  if position(v_corrected in v_definition) > 0 then
    return; -- idempotent after deployment
  end if;

  if position(v_existing in v_definition) = 0 then
    raise exception 'GRAPH_CHAPTER_PROJECTION_COPY_FILTER_NOT_FOUND';
  end if;

  -- Preserve runtime nodes and the exact actor/project authority guards.
  -- Only source-owned planned chapters stop being inherited from history.
  execute replace(v_definition, v_existing, v_corrected);
end;
$migration$;
