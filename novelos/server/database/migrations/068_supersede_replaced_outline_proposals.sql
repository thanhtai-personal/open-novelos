-- A newer pending proposal for the same project-stable outline node replaces
-- the older candidate. Keep the old review/version/edge as history, but make
-- it impossible to approve accidentally.
create or replace function public.supersede_replaced_outline_proposals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_edge public.outline_refinement_edges%rowtype;
  v_old_review public.review_items%rowtype;
begin
  if new.target_type <> 'DOCUMENT'
     or new.review_type <> 'OUTLINE_PROPOSAL'
     or new.status <> 'PENDING_REVIEW'
     or new.target_version_id is null then
    return new;
  end if;

  -- The capture trigger sorts before this trigger, so only verified lineage
  -- edges participate. Sorted locks serialize competing proposals without
  -- deadlocks when one proposal contains several units.
  for v_new_edge in
    select edge_row.*
    from public.outline_refinement_edges edge_row
    where edge_row.review_id = new.id
      and edge_row.status = 'PENDING_REVIEW'
    order by edge_row.child_stable_id, edge_row.child_resolution_level
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        v_new_edge.project_id::text || ':' ||
        v_new_edge.child_resolution_level::text || ':' ||
        v_new_edge.child_stable_id,
        0
      )
    );

    for v_old_review in
      select old_review.*
      from public.review_items old_review
      where old_review.project_id = new.project_id
        and old_review.id <> new.id
        and old_review.target_type = 'DOCUMENT'
        and old_review.review_type = 'OUTLINE_PROPOSAL'
        and old_review.status = 'PENDING_REVIEW'
        and exists (
          select 1
          from public.outline_refinement_edges old_edge
          where old_edge.review_id = old_review.id
            and old_edge.project_id = v_new_edge.project_id
            and old_edge.child_stable_id = v_new_edge.child_stable_id
            and old_edge.child_resolution_level = v_new_edge.child_resolution_level
            and old_edge.status = 'PENDING_REVIEW'
        )
      for update of old_review
    loop
      update public.review_items
      set status = 'STALE',
          review_note = pg_catalog.left(
            pg_catalog.concat_ws(
              E'\n',
              nullif(review_note, ''),
              'Superseded by newer outline proposal ' || new.id::text
            ),
            4000
          )
      where id = v_old_review.id;

      update public.story_document_versions
      set status = 'SUPERSEDED'
      where id = v_old_review.target_version_id
        and version_kind = 'PROPOSAL'
        and status in ('PENDING_REVIEW', 'STALE');

      update public.outline_refinement_edges
      set status = 'SUPERSEDED', updated_at = now()
      where review_id = v_old_review.id
        and child_stable_id = v_new_edge.child_stable_id
        and child_resolution_level = v_new_edge.child_resolution_level
        and status in ('PENDING_REVIEW', 'STALE');
    end loop;
  end loop;

  return new;
end;
$$;

revoke execute on function public.supersede_replaced_outline_proposals()
  from public, anon, authenticated;

drop trigger if exists supersede_replaced_outline_proposals_on_insert
  on public.review_items;
create trigger supersede_replaced_outline_proposals_on_insert
after insert on public.review_items
for each row execute function public.supersede_replaced_outline_proposals();
