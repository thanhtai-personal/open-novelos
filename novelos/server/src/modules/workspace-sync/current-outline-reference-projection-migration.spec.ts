import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/141_current_outline_node_owned_references.sql',
  ),
  'utf8',
);
const nodeOwnedMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/140_retire_story_graph_edge_table.sql',
  ),
  'utf8',
);

describe('current approved outline references in node-owned Graph rebuilds', () => {
  it('projects each current unit reference into the temporary stage before node materialization', () => {
    expect(migration).toContain('pg_temp.story_graph_outline_units');
    expect(migration).toContain("unit.unit_json->'references'");
    expect(migration).toContain('pg_temp.story_graph_edge_stage');
    expect(migration).toContain('rebuild_story_graph_from_cloud_legacy_edges');
    expect(migration).toContain('sourceVersionId');
    expect(migration).toContain('sourceStableId');
    for (const type of [
      'CANON',
      'CHARACTER',
      'CHARACTER_APPEARS',
      'MOTIF',
      'IDEA',
      'SKILL',
      'STYLE',
      'RESEARCH',
      'CHAPTER_SOURCE',
    ]) {
      expect(migration).toContain(`'${type}'`);
    }
    expect(migration).toContain("'outline_links_canon'");
    expect(migration).toContain("'outline_character_appears'");
    expect(migration).toContain("'outline_uses_resource'");
    expect(migration).toContain("'references'");
  });

  it('limits projection to exact approved versions and existing active targets without copying parent links', () => {
    expect(migration).toContain(
      'document_row.current_active_version_id = unit.version_id',
    );
    expect(migration).toContain(
      "version_row.status in ('APPROVED', 'PUBLISHED')",
    );
    expect(migration).toContain("ref.value->>'resolutionState'");
    expect(migration).toContain('target.snapshot_id = v_snapshot_id');
    expect(migration).toContain(
      "v_edge.data_json->>''verification'' = ''CURRENT_APPROVED_OUTLINE''",
    );
    expect(migration).toContain('materialize_story_graph_node_links');
    expect(migration).toContain('CURRENT_OUTLINE_GRAPH_EDGE_NOT_MATERIALIZED');
    expect(migration).toContain("coalesce(source.data_json->'canons'");
    expect(migration).not.toContain('insert into public.story_graph_edges');
    expect(migration).not.toContain('update public.story_document_versions');
  });

  it('patches the installed rebuild and materializer at their existing anchors', () => {
    expect(nodeOwnedMigration).toContain(
      '  -- Resource usage is projected to a unit only when usage evidence names that',
    );
    expect(nodeOwnedMigration).toContain(
      '  perform public.materialize_story_graph_node_links(v_snapshot_id);',
    );
    expect(nodeOwnedMigration).toContain(
      'if v_field is not null and not (v_original ? v_field) then',
    );
    expect(nodeOwnedMigration).toContain(
      "if v_links <> '{}'::jsonb and not (v_original ? 'links') then",
    );
    expect(nodeOwnedMigration).toContain(
      "if v_details <> '{}'::jsonb and not (v_original ? 'linkDetails') then",
    );
    expect(nodeOwnedMigration).toContain(
      "when v_edge.target_kind in ('character', 'character-collection') then 'characters'",
    );
    expect(migration).toContain(
      "when v_edge.kind = ''outline_links_canon'' then ''canons''",
    );
    expect(migration).toContain(
      "v_links is distinct from v_original->''links''",
    );
    expect(migration).toContain(
      "v_details is distinct from v_original->''linkDetails''",
    );
    expect(migration).toContain('begin;');
    expect(migration).toContain('commit;');
  });
});
