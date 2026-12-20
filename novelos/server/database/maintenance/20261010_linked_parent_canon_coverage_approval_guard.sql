-- Preserve the linked-parent-first canon budget at outline approval.
-- Only routing-required proposals must carry a routing read receipt.
-- Independently verify exact referenced owner version/revision snapshots.
-- This non-destructive forward migration patches the existing guard in-place,
-- preserving all previously deployed concurrency, major-event and graph checks.
do $linked_outline_canon$
declare
  v_definition text;
begin
  select pg_catalog.pg_get_functiondef(
    'public.assert_outline_canon_coverage_current()'::pg_catalog.regprocedure
  ) into v_definition;

  if v_definition is null then
    raise exception 'Outline canon coverage guard is missing';
  end if;

  if pg_catalog.strpos(v_definition,
      'if v_coverage->''routingRequired'' is distinct from ''false''::jsonb then') > 0 then
    return;
  end if;

  if pg_catalog.strpos(v_definition,
       'or v_coverage->''routingRead'' is distinct from ''true''::jsonb') = 0
     or pg_catalog.strpos(v_definition,'  for v_route_row in') = 0
     or pg_catalog.strpos(v_definition,'  -- Every declared required owner') = 0 then
    raise exception 'Unexpected outline coverage guard version; stop without changing it';
  end if;

  v_definition := pg_catalog.replace(
    v_definition,
    'or v_coverage->''routingRead'' is distinct from ''true''::jsonb',
    'or (v_coverage->''routingRequired'' is distinct from ''false''::jsonb and v_coverage->''routingRead'' is distinct from ''true''::jsonb)'
  );

  v_definition := pg_catalog.replace(
    v_definition,
    '  for v_route_row in',
    '  if v_coverage->''routingRequired'' is distinct from ''false''::jsonb then' ||
      pg_catalog.chr(10) || '  for v_route_row in'
  );

  v_definition := pg_catalog.replace(
    v_definition,
    '  -- Every declared required owner',
    '  end if;' || pg_catalog.chr(10) || '  -- Every declared required owner'
  );

  execute v_definition;
end;
$linked_outline_canon$;
