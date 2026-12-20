import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/106_l7_chapter_map_handoff.sql',
  ),
  'utf8',
);

describe('L7 chapter-map handoff migration', () => {
  it('allows only the max-depth 7->7 edge in addition to normal adjacency', () => {
    expect(migration).toMatch(/parent_resolution_level between 1 and 7/u);
    expect(migration).toMatch(
      /child_resolution_level = parent_resolution_level \+ 1[\s\S]*parent_resolution_level = 7 and child_resolution_level = 7/u,
    );
  });

  it('captures same-level lineage only for an L7 chapter map bound to its exact ARC source', () => {
    expect(migration).toMatch(
      /v_child_document\.document_type = 'CHAPTER_OUTLINE'[\s\S]*v_child_level = 7[\s\S]*v_parent_level = 7/u,
    );
    expect(migration).toMatch(
      /v_parent_document\.document_type <> 'ARC_OUTLINE'/u,
    );
    expect(migration).toMatch(/sourceOutlineVersionId/u);
  });

  it('defines every replaced guard exactly once and ends after schema reload', () => {
    expect(
      migration.match(
        /create or replace function public\.assert_ai_chapter_map_source\(/gu,
      ),
    ).toHaveLength(1);
    expect(
      migration.match(
        /create or replace function public\.assert_ai_chapter_map_source_ancestry\(/gu,
      ),
    ).toHaveLength(1);
    expect(
      migration.match(
        /create or replace function public\.assert_ai_outline_refinements_complete\(/gu,
      ),
    ).toHaveLength(1);
    expect(migration.match(/notify pgrst, 'reload schema';/gu)).toHaveLength(1);
    expect(migration.trimEnd()).toMatch(/notify pgrst, 'reload schema';$/u);
  });

  it('keeps delegated approval and prose lineage guards aware of the L7 packaging exception', () => {
    expect(migration).toMatch(
      /create or replace function public\.assert_ai_outline_approval/u,
    );
    expect(migration).toMatch(
      /create or replace function public\.assert_ai_chapter_map_source_ancestry/u,
    );
    expect(migration).toMatch(
      /create or replace function public\.assert_ai_outline_refinements_complete/u,
    );
    expect(migration).toMatch(
      /create or replace function public\.guard_delegated_ai_chapter_lineage/u,
    );
    expect(migration).toMatch(/v_source_level <> 7/u);
  });
});
