import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/074_outline_refinement_levels_1_to_7.sql',
  ),
  'utf8',
);
const adjacencyMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/067_outline_refinement_edges.sql',
  ),
  'utf8',
);

describe('adaptive outline refinement level migration', () => {
  it('widens normalized edge constraints through L7 without changing adjacency semantics', () => {
    expect(migration).toMatch(/parent_resolution_level between 1 and 6/u);
    expect(migration).toMatch(/child_resolution_level between 2 and 7/u);
    expect(adjacencyMigration).toMatch(
      /child_resolution_level\s*=\s*parent_resolution_level\s*\+\s*1/u,
    );
  });

  it('updates capture validation and backfills eligible outline proposals', () => {
    expect(migration).toMatch(
      /create or replace function public\.capture_outline_refinement_edges/u,
    );
    expect(migration).toMatch(
      /v_child_level is null or v_child_level not between 2 and 7/u,
    );
    expect(migration).toMatch(
      /v_parent_level is distinct from v_child_level - 1/u,
    );
    expect(migration).toMatch(
      /for v_review in[\s\S]*?capture_outline_refinement_edges\(v_review\.id\)/u,
    );
  });

  it('preserves server-only execution for lineage capture', () => {
    expect(migration).toMatch(
      /revoke execute on function public\.capture_outline_refinement_edges\(uuid\)/u,
    );
    expect(migration).toMatch(
      /grant execute on function public\.capture_outline_refinement_edges\(uuid\) to service_role/u,
    );
  });
});
