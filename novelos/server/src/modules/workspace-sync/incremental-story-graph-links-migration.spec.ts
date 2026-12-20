import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('incremental Story Graph link completion migration', () => {
  const sql = readFileSync(
    join(
      __dirname,
      '../../../database/migrations/168_incremental_story_graph_link_completion.sql',
    ),
    'utf8',
  );

  it('is server-only and enforces the project author boundary', () => {
    expect(sql).toContain(
      'public.can_manage_story_project(p_project_id, p_actor_id)',
    );
    expect(sql).toMatch(/security definer[\s\S]*set search_path = ''/i);
    expect(sql).toMatch(
      /revoke execute on function public\.complete_story_graph_links_incremental[\s\S]*from public, anon, authenticated/i,
    );
    expect(sql).toMatch(
      /grant execute on function public\.complete_story_graph_links_incremental[\s\S]*to service_role/i,
    );
  });

  it('reads current approved outline references and exact refinement sources', () => {
    expect(sql).toContain('document_row.current_active_version_id');
    expect(sql).toContain("version_row.status in ('APPROVED', 'PUBLISHED')");
    expect(sql).toContain(
      "source.provenance_json->>'versionId' = unit.version_id::text",
    );
    expect(sql).toContain("'references'");
    expect(sql).toContain("'refinesFrom'");
    expect(sql).toContain("'outline_refines_parent'");
    expect(sql).toContain("'outline_links_canon'");
    expect(sql).toContain("'outline_character_appears'");
    expect(sql).toContain("'outline_uses_resource'");
  });

  it('only appends missing link IDs and does not reconstruct graph nodes', () => {
    expect(sql).toContain('if v_array ? v_candidate.to_id then');
    expect(sql).toContain('if not p_dry_run then');
    expect(sql).toContain(
      'v_array := v_array || pg_catalog.to_jsonb(v_candidate.to_id)',
    );
    expect(sql).toMatch(
      /update public\.story_graph_nodes node\s+set data_json = v_data/i,
    );
    expect(sql).not.toMatch(/rebuild_story_graph_from_cloud\s*\(/i);
    expect(sql).not.toMatch(/insert\s+into\s+public\.story_graph_nodes/i);
    expect(sql).not.toMatch(/delete\s+from\s+public\.story_graph_nodes/i);
    expect(sql).not.toMatch(/update\s+public\.story_graph_snapshots\s+set/i);
  });
});
