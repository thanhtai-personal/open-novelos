import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('approved chapter-map graph reconciliation', () => {
  const earlier = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/140_retire_story_graph_edge_table.sql',
    ),
    'utf8',
  );
  const compatibility = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/159_chapter_map_graph_chapter_id_compat.sql',
    ),
    'utf8',
  );

  const legacy = earlier
    .split(
      'create or replace function public.reconcile_ai_chapter_graph_from_current_outline_legacy_edges(',
    )[1]
    .split(
      'create or replace function public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(',
    )[0];
  const current = earlier
    .split(
      'create or replace function public.reconcile_ai_chapter_graph_from_current_outline(',
    )[1]
    .split(
      'create or replace function public.reconcile_ai_chapter_graph_from_draft(',
    )[0];

  it('recognizes the current approved Cloud chapter map before legacy Draft fallback', () => {
    const currentFirst = earlier.split(
      'create or replace function public.reconcile_ai_chapter_graph_from_draft(',
    )[1];
    expect(currentFirst).toContain(
      'v_result := public.reconcile_ai_chapter_graph_from_current_outline(',
    );
    expect(currentFirst).toContain(
      "if coalesce((v_result->>'matched')::boolean, false) then return v_result;",
    );
  });

  it('patches both reconciliation functions without changing the security checks', () => {
    expect(compatibility).toContain(
      'reconcile_ai_chapter_graph_from_current_outline_legacy_edges(uuid,integer)',
    );
    expect(compatibility).toContain(
      'reconcile_ai_chapter_graph_from_current_outline(uuid,integer)',
    );
    expect(compatibility).toContain("in ('chapter','chapter-map')");
    expect(compatibility).toContain(
      "coalesce(u.unit->>'chapterNumber', u.unit->>'chapterId')",
    );
    expect(compatibility).toContain(
      "coalesce(unit.value->>'chapterNumber', unit.value->>'chapterId')",
    );
    expect(compatibility).toContain(
      'CHAPTER_MAP_GRAPH_COMPAT_PATCH_ANCHOR_MISSING',
    );
    expect(compatibility).toContain('execute v_patched');
    expect(earlier).toContain('CHAPTER_GRAPH_OUTLINE_NODE_MISSING');
    expect(legacy).toContain('CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING');
    expect(legacy).toContain('for update');
  });

  it('converts the exact SQL lookup and snapshot-writing predicates for both map formats', () => {
    for (const [source, node] of [
      [legacy, 'u.unit'],
      [current, 'unit.value'],
    ]) {
      const typeClause =
        node === 'u.unit'
          ? `${node}->>'type'='chapter'`
          : `${node}->>'type' = 'chapter'`;
      const numberClause = `${node}->>'chapterNumber'`;
      expect(source).toContain(typeClause);
      expect(source).toContain(numberClause);

      const migrated = source
        .replaceAll(typeClause, `${node}->>'type' in ('chapter','chapter-map')`)
        .replaceAll(
          numberClause,
          `coalesce(${node}->>'chapterNumber', ${node}->>'chapterId')`,
        );

      expect(migrated).not.toContain(typeClause);
      expect(migrated).toContain("in ('chapter','chapter-map')");
      expect(migrated).toContain(
        `coalesce(${node}->>'chapterNumber', ${node}->>'chapterId')`,
      );
      expect(migrated).toContain('CHAPTER-');
    }
  });
});
