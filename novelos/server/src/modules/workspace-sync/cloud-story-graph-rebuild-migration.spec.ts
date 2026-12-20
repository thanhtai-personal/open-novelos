import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/109_cloud_story_graph_library_projection.sql',
  ),
  'utf8',
);

const currentRefinementMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/110_story_graph_current_outline_refinements.sql',
  ),
  'utf8',
);

const activeReferenceMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/121_reconcile_active_outline_graph_resources.sql',
  ),
  'utf8',
);

const plannedChapterProjectionMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/120_exclude_deleted_chapter_map_nodes_from_story_graph_rebuild.sql',
  ),
  'utf8',
);

describe('Cloud Story Graph library projection migration', () => {
  it('indexes every supported current owner and reusable library type with stable identity and scope', () => {
    expect(migration).toMatch(
      /create or replace function public\.rebuild_story_graph_from_cloud/u,
    );
    for (const table of [
      'story_documents',
      'story_entities',
      'story_ideas',
      'story_motifs',
      'story_skills',
      'story_styles',
    ]) {
      expect(migration).toMatch(new RegExp(`public\\.${table}`, 'u'));
    }
    for (const kind of [
      'canon',
      'character',
      'motif',
      'idea',
      'skill',
      'style',
      'research',
    ]) {
      expect(migration).toContain(`'${kind}'`);
    }
    expect(migration).toMatch(/resourceScope/u);
    expect(migration).toMatch(/'GLOBAL'/u);
    expect(migration).toMatch(/'PROJECT'/u);
    expect(migration).toMatch(/sourceFile/u);
    expect(migration).toMatch(/coalesce\(resource\.source_ref, 'ideas\/'/u);
    expect(migration).toMatch(
      /coalesce\(resource\.source_ref, 'library\/motifs\/'/u,
    );
  });

  it('projects current outline units, direct usage, character appearances, and child-to-parent refinement without cloning links', () => {
    expect(migration).toMatch(/outlineUnits/u);
    expect(migration).toMatch(/public\.outline_refinement_edges/u);
    expect(migration).toMatch(/'outline_refines_parent'/u);
    expect(migration).toMatch(/'outline_links_canon'/u);
    expect(migration).toMatch(/'outline_character_appears'/u);
    expect(migration).toMatch(/'outline_uses_resource'/u);
    expect(migration).not.toMatch(
      /insert[\s\S]{0,120}inherited[\s\S]{0,120}story_graph_edges/iu,
    );
  });

  it('keeps rebuild snapshots immutable, filters soft-deleted owners, and cannot create dangling edges', () => {
    expect(migration).toMatch(/sync_deleted_at is null/u);
    expect(migration).toMatch(/status = 'SUPERSEDED'/u);
    expect(migration).toMatch(/activate_story_graph_snapshot/u);
    expect(migration).toMatch(/join public\.story_graph_nodes target/u);
    expect(migration).toMatch(/foreign key/u);
  });

  it('restricts rebuild execution to the service role', () => {
    expect(migration).toMatch(
      /revoke execute on function public\.rebuild_story_graph_from_cloud\(uuid, uuid\)/u,
    );
    expect(migration).toMatch(
      /grant execute on function public\.rebuild_story_graph_from_cloud\(uuid, uuid\) to service_role/u,
    );
  });

  it('projects explicit refinement lineage from the current outline version when review edges belong to an older approved proposal', () => {
    expect(currentRefinementMigration).toMatch(/unit_json->'refinesFrom'/u);
    expect(currentRefinementMigration).toMatch(
      /parent\.document_id::text\s*=\s*refinement\.value->>'outlineId'/u,
    );
    expect(currentRefinementMigration).toMatch(
      /parent\.stable_id\s*=\s*refinement\.value->>'stableId'/u,
    );
    expect(currentRefinementMigration).toMatch(
      /parent\.version_id::text\s*=\s*refinement\.value->>'sourceVersionId'/u,
    );
    expect(currentRefinementMigration).toMatch(
      /child\.resolution_level\s*=\s*parent\.resolution_level\s*\+\s*1/u,
    );
    expect(currentRefinementMigration).toMatch(
      /on conflict \(snapshot_id, edge_id\) do nothing/u,
    );
  });

  it('recovers exact CURRENT approved outline references even when link review rows target older proposals', () => {
    expect(activeReferenceMigration).toMatch(
      /pg_temp\.story_graph_outline_units/u,
    );
    expect(activeReferenceMigration).toMatch(/unit\.unit_json->'references'/u);
    expect(activeReferenceMigration).toMatch(/CURRENT_APPROVED_OUTLINE/u);
    expect(activeReferenceMigration).toMatch(/'outline_character_appears'/u);
    expect(activeReferenceMigration).toMatch(/'outline_links_canon'/u);
    expect(activeReferenceMigration).toMatch(/'outline_uses_resource'/u);
    expect(activeReferenceMigration).toMatch(
      /join public\.story_graph_nodes target/u,
    );
    expect(activeReferenceMigration).toMatch(/not exists/u);
    expect(activeReferenceMigration).toMatch(
      /existing\.from_node_id = candidate\.from_id/u,
    );
    expect(activeReferenceMigration).toMatch(
      /existing\.to_node_id = candidate\.to_id/u,
    );
    expect(activeReferenceMigration).not.toMatch(
      /insert into public\.outline_graph_links/u,
    );
    expect(activeReferenceMigration).not.toMatch(
      /update public\.story_document_versions/u,
    );
  });

  it('does not carry chapter nodes from deleted or replaced chapter maps into rebuilt current graph', () => {
    // The Cloud rebuild currently inherits non-owner semantic nodes. The
    // deleted-map chapter projection must be excluded alongside Cloud owners.
    expect(plannedChapterProjectionMigration).toContain(
      'rebuild_story_graph_from_cloud(uuid,uuid)',
    );
    expect(plannedChapterProjectionMigration).toContain(
      "'cloud-current-chapter-outline'",
    );
    expect(plannedChapterProjectionMigration).toContain('pg_get_functiondef');
    expect(plannedChapterProjectionMigration).toContain(
      'execute replace(v_definition, v_existing, v_corrected)',
    );
    // Migration must not delete immutable historical graph snapshots or story owners.
    expect(plannedChapterProjectionMigration).not.toMatch(
      /delete from public\\.story_graph_(?:nodes|edges|snapshots)/iu,
    );
    expect(plannedChapterProjectionMigration).not.toMatch(
      /update public\\.story_documents/iu,
    );
  });
});
