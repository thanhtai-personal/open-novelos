import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const permissionMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/182_ai_story_graph_reconciliation_permission.sql',
  ),
  'utf8',
);
const reconcileMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/183_active_story_graph_cleanup.sql',
  ),
  'utf8',
);

describe('AI Story Graph reconciliation migrations', () => {
  it('adds a distinct permission and never aliases it to soft delete', () => {
    expect(permissionMigration).toContain('story.graph.reconcile');
    expect(permissionMigration).toContain('story.soft_delete');
    expect(permissionMigration).toMatch(
      /p_permission not in \([\s\S]*?story\.graph\.reconcile/u,
    );
    expect(permissionMigration).toMatch(
      /revoke_author_mcp_session_permission/u,
    );
  });

  it('counts node-owned links from the canonical JSON object and only keeps live endpoints', () => {
    expect(reconcileMigration).toContain(
      "jsonb_each(case when jsonb_typeof(source.data_json->'links') = 'object'",
    );
    expect(reconcileMigration).toContain("source.data_json->'characters'");
    expect(reconcileMigration).toContain("source.data_json->'canons'");
    expect(reconcileMigration).toContain("source.data_json->'motifs'");
    expect(reconcileMigration).toContain("source.data_json->'resources'");
    expect(reconcileMigration).toContain('excludedStaleReferencePairCount');
    expect(reconcileMigration).toContain('referenceEndpointCoverageVerified');
  });

  it('rebuilds a new immutable ACTIVE snapshot from live owners and preserves history', () => {
    expect(reconcileMigration).toContain(
      'rebuild_story_graph_from_cloud(p_project_id, p_actor_id)',
    );
    expect(reconcileMigration).toContain('novelos_current_story_graph_nodes');
    expect(reconcileMigration).toContain('excludedStaleNodeCount');
    expect(reconcileMigration).toContain("status = 'ACTIVE'");
    expect(reconcileMigration).not.toMatch(
      /delete\s+from\s+public\.story_(documents|entities|ideas|motifs|skills|styles)/iu,
    );
    expect(reconcileMigration).not.toMatch(
      /delete\s+from\s+public\.story_graph_(nodes|snapshots)/iu,
    );
  });
});
