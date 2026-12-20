-- Materialize the chapter linked-list pointer on chapter nodes.
-- sequence_next (scope=chapter) is the sole ordering relation; data_json.next is
-- its denormalized successor pointer, independent of prose/canon/projections.
-- Do not edit published chapter documents or world-state on graph writes.
create or replace function public.sync_chapter_linked_list_next_pointer()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_snapshot_id uuid;
  v_from_id text;
  v_edge_count integer;
  v_next_id text;
begin
  if tg_op = 'DELETE' then
    if old.kind <> 'sequence_next' or old.scope is distinct from 'chapter' then
      return old;
    end if;
    v_snapshot_id := old.snapshot_id;
    v_from_id := old.from_node_id;
  else
    if tg_op = 'UPDATE' then
      if old.kind = 'sequence_next' and old.scope = 'chapter'
        and (old.snapshot_id is distinct from new.snapshot_id
          or old.from_node_id is distinct from new.from_node_id
          or old.kind is distinct from new.kind
          or old.scope is distinct from new.scope) then
      update public.story_graph_nodes n
        set data_json = pg_catalog.jsonb_set(
          coalesce(n.data_json, '{}'::jsonb), '{next}',
          (select case when count(*) = 1 then pg_catalog.to_jsonb(min(e.to_node_id)) else 'null'::jsonb end
            from public.story_graph_edges e
            where e.snapshot_id = old.snapshot_id and e.kind = 'sequence_next'
              and e.scope = 'chapter' and e.from_node_id = old.from_node_id), true)
      where n.snapshot_id = old.snapshot_id and n.node_id = old.from_node_id
        and n.kind = 'chapter';
      end if;
    end if;
    if new.kind <> 'sequence_next' or new.scope is distinct from 'chapter' then
      return new;
    end if;
    v_snapshot_id := new.snapshot_id;
    v_from_id := new.from_node_id;
  end if;

  select count(*), min(e.to_node_id)
    into v_edge_count, v_next_id
  from public.story_graph_edges e
  where e.snapshot_id = v_snapshot_id
    and e.kind = 'sequence_next' and e.scope = 'chapter'
    and e.from_node_id = v_from_id;

  -- Do not assign an arbitrary successor when the edge data is ambiguous.
  update public.story_graph_nodes n
    set data_json = pg_catalog.jsonb_set(
      coalesce(n.data_json, '{}'::jsonb),
      '{next}',
      case when v_edge_count = 1 then pg_catalog.to_jsonb(v_next_id) else 'null'::jsonb end,
      true)
  where n.snapshot_id = v_snapshot_id
    and n.node_id = v_from_id
    and n.kind = 'chapter';
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists story_graph_chapter_linked_list_next on public.story_graph_edges;
create trigger story_graph_chapter_linked_list_next
after insert or update or delete on public.story_graph_edges
for each row execute function public.sync_chapter_linked_list_next_pointer();

-- Backfill only ACTIVE projections; old SUPERSEDED snapshots remain historical.
update public.story_graph_nodes n
set data_json = pg_catalog.jsonb_set(
  coalesce(n.data_json, '{}'::jsonb), '{next}',
  (select case when count(*) = 1 then pg_catalog.to_jsonb(min(e.to_node_id)) else 'null'::jsonb end
     from public.story_graph_edges e
    where e.snapshot_id = n.snapshot_id
      and e.kind = 'sequence_next'
      and e.scope = 'chapter'
      and e.from_node_id = n.node_id), true)
where n.kind = 'chapter'
  and exists (select 1 from public.story_graph_snapshots s
              where s.id = n.snapshot_id and s.status = 'ACTIVE');
