import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('current approved Cloud chapter map preflight', () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/111_current_cloud_chapter_map_graph_reconciliation.sql',
    ),
    'utf8',
  );

  it('uses the current approved Cloud chapter map and exact chapter outline nodes', () => {
    expect(migration).toMatch(
      /reconcile_ai_chapter_graph_from_current_outline/iu,
    );
    expect(migration).toMatch(/d\.document_type='CHAPTER_OUTLINE'/u);
    expect(migration).toMatch(/v\.status='APPROVED'/u);
    expect(migration).toMatch(/'outline:' \|\| v_map\.id::text/u);
    expect(migration).toMatch(/'chapter_candidate_outline'/u);
    expect(migration).toMatch(/CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING/u);
  });

  it('only falls back to legacy Draft if no current map owns the chapter', () => {
    expect(migration).toMatch(
      /if coalesce\(\(v_result->>'matched'\)::boolean,false\) then return v_result/u,
    );
    expect(migration).toMatch(
      /reconcile_ai_chapter_graph_from_draft_before_unique_owner/u,
    );
    expect(migration).toMatch(/CHAPTER_GRAPH_CURRENT_MAP_AMBIGUOUS/u);
  });

  it('keeps story source and historical reviews unchanged', () => {
    expect(migration).not.toMatch(/update public\.story_document_versions/iu);
    expect(migration).not.toMatch(/update public\.story_documents/iu);
    expect(migration).not.toMatch(/update public\.outline_refinement_edges/iu);
    expect(migration).toMatch(/v_active\.id/u);
    expect(migration).toMatch(/v_new_id/u);
  });
});
