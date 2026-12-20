import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/068_supersede_replaced_outline_proposals.sql',
  ),
  'utf8',
);
const edgeMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/067_outline_refinement_edges.sql',
  ),
  'utf8',
);

describe('superseded cross-level outline proposals migration', () => {
  it('supersedes older pending reviews for the same project-stable node identity', () => {
    expect(migration).toMatch(
      /create or replace function public\.supersede_replaced_outline_proposals\(\)/u,
    );
    expect(migration).toMatch(/new\.review_type <> 'OUTLINE_PROPOSAL'/u);
    expect(migration).toMatch(
      /old_edge\.child_stable_id = v_new_edge\.child_stable_id/u,
    );
    expect(migration).toMatch(
      /old_edge\.child_resolution_level = v_new_edge\.child_resolution_level/u,
    );
    expect(migration).toMatch(/pg_advisory_xact_lock/u);
    expect(migration).toMatch(/set status = 'STALE'/u);
    expect(migration).toMatch(
      /set status = 'SUPERSEDED'[\s\S]*?version_kind = 'PROPOSAL'/u,
    );
    expect(migration).toMatch(
      /set status = 'SUPERSEDED'[\s\S]*?outline_refinement_edges/u,
    );
  });

  it('runs after edge capture and preserves superseded reviews as non-approvable history', () => {
    expect(edgeMigration).toMatch(
      /create trigger capture_outline_refinement_edges_on_review_insert[\s\S]*?after insert on public\.review_items/u,
    );
    expect(migration).toMatch(
      /create trigger supersede_replaced_outline_proposals_on_insert[\s\S]*?after insert on public\.review_items/u,
    );
    expect(
      'capture_outline_refinement_edges_on_review_insert'.localeCompare(
        'supersede_replaced_outline_proposals_on_insert',
      ),
    ).toBeLessThan(0);
    expect(migration).toMatch(/review_note =/u);
  });
});
