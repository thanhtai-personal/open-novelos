import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/076_story_graph_read_constraints.sql',
  ),
  'utf8',
);

describe('story graph read constraints migration', () => {
  it('preserves edge context metadata needed by bounded graph traversal', () => {
    expect(migration).toMatch(
      /alter table public\.story_graph_edges[\s\S]*?add column if not exists data_json jsonb/u,
    );
  });

  it('keeps graph evidence bound to the active snapshot at approval time', () => {
    expect(migration).toMatch(/assert_outline_graph_evidence_current/u);
    expect(migration).toMatch(/active_story_graph_snapshot_id/u);
    expect(migration).toMatch(/GRAPH_COVERAGE_STALE/u);
    expect(migration).toMatch(
      /before update of status on public\.review_items/u,
    );
  });
});
