-- Accept Cloud CHAPTER_OUTLINE chapter-map units bound by chapterId.
-- Earlier reconciliations only understood imported legacy units
-- (type='chapter', chapterNumber=N), so a current approved chapter-map
-- (type='chapter-map', chapterId=N) was ignored. The fallback then tried to
-- reconcile a stale imported Draft and raised CHAPTER_GRAPH_OUTLINE_NODE_MISSING.
--
-- Patch both the current-map resolver and its snapshot writer, preserving
-- the existing version/owner checks, atomic rebuild and node-owned links.
-- Do not edit historical migrations or mutate chapter content/permissions.
begin;

do $chapter_map_compat$
declare
  v_signature text;
  v_definition text;
  v_patched text;
  v_type_before text;
  v_type_after text;
  v_number_before text;
  v_number_after text;
begin
  foreach v_signature in array array[
    'public.reconcile_ai_chapter_graph_from_current_outline_legacy_edges(uuid,integer)',
    'public.reconcile_ai_chapter_graph_from_current_outline(uuid,integer)'
  ] loop
    select pg_catalog.pg_get_functiondef(v_signature::regprocedure)
      into v_definition;

    if v_signature like '%_legacy_edges%' then
      v_type_before := $pattern$u.unit->>'type'='chapter'$pattern$;
      v_type_after := $pattern$u.unit->>'type' in ('chapter','chapter-map')$pattern$;
      v_number_before := $pattern$u.unit->>'chapterNumber'$pattern$;
      v_number_after := $pattern$coalesce(u.unit->>'chapterNumber', u.unit->>'chapterId')$pattern$;
    else
      v_type_before := $pattern$unit.value->>'type' = 'chapter'$pattern$;
      v_type_after := $pattern$unit.value->>'type' in ('chapter','chapter-map')$pattern$;
      v_number_before := $pattern$unit.value->>'chapterNumber'$pattern$;
      v_number_after := $pattern$coalesce(unit.value->>'chapterNumber', unit.value->>'chapterId')$pattern$;
    end if;

    -- Idempotent for databases where this migration was already applied.
    if pg_catalog.strpos(v_definition, v_type_after) > 0
       and pg_catalog.strpos(v_definition, v_number_after) > 0 then
      continue;
    end if;

    -- Abort on unknown function bodies instead of deploying a partial fix.
    if pg_catalog.strpos(v_definition, v_type_before) = 0
       or pg_catalog.strpos(v_definition, v_number_before) = 0 then
      raise exception 'CHAPTER_MAP_GRAPH_COMPAT_PATCH_ANCHOR_MISSING: %',
        v_signature;
    end if;

    v_patched := pg_catalog.replace(v_definition, v_type_before, v_type_after);
    v_patched := pg_catalog.replace(v_patched, v_number_before, v_number_after);

    if pg_catalog.strpos(v_patched, v_type_after) = 0
       or pg_catalog.strpos(v_patched, v_number_after) = 0 then
      raise exception 'CHAPTER_MAP_GRAPH_COMPAT_PATCH_FAILED: %', v_signature;
    end if;

    execute v_patched;
  end loop;
end;
$chapter_map_compat$;

notify pgrst, 'reload schema';
commit;
