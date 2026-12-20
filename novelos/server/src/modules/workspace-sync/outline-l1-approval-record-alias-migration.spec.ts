import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/107_fix_l1_outline_approval_record_alias.sql',
  ),
  'utf8',
);

describe('L1 outline approval record-alias migration', () => {
  it('replaces the approval guard without sharing a name between its record and SQL alias', () => {
    expect(migration).toMatch(
      /create or replace function public\.assert_ai_outline_approval\(/u,
    );
    expect(migration).toMatch(/v_refinement record;/u);
    expect(migration).toMatch(
      /from public\.outline_refinement_edges refinement/u,
    );
    expect(migration).not.toMatch(/\bedge record;/u);
    expect(migration).not.toMatch(
      /from public\.outline_refinement_edges edge/u,
    );
  });

  it('preserves the valid L1 early return after rejecting refinement edges', () => {
    expect(migration).toMatch(
      /if v_child_level = 1 then[\s\S]*raise exception 'INVALID_REFINEMENT_LEVEL';[\s\S]*return;/u,
    );
  });

  it('does not rewrite existing story data', () => {
    expect(migration).not.toMatch(/update\s+public\./iu);
    expect(migration).not.toMatch(/insert\s+into\s+public\./iu);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/u);
  });
});
