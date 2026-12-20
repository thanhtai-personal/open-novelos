import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('approved chapter map graph repair at AI preflight', () => {
  const sql = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/125_auto_reconcile_approved_chapter_map_graph.sql',
    ),
    'utf8',
  );

  it('rebuilds the active graph from current Cloud source when approved chapter outline nodes are absent', () => {
    expect(sql).toMatch(/rebuild_story_graph_from_cloud/u);
    expect(sql).toMatch(/CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING/u);
    expect(sql).toMatch(/v_map_version\.id/u);
    expect(sql).toMatch(/v_active\.id/u);
  });

  it('requires the exact source version on every chapter outline node and rechecks after rebuilding', () => {
    expect(sql).toMatch(/provenance_json->>'versionId'/u);
    expect(sql).toMatch(
      /reconciliation.*(verify|retry)|verify.*reconciliation/iu,
    );
  });

  it('preserves source documents, outline stable identities, and immutable snapshots', () => {
    expect(sql).not.toMatch(/update public\.story_document_versions/iu);
    expect(sql).not.toMatch(/update public\.story_documents/iu);
    expect(sql).toMatch(/CHAPTER-/u);
  });
});
