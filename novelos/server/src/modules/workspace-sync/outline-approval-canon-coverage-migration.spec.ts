import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/075_task_scoped_canon_read_budget.sql',
  ),
  'utf8',
);

describe('outline approval canon coverage guard migration', () => {
  it('revalidates routing and required-owner snapshots on the review approval write', () => {
    expect(migration).toMatch(
      /create or replace function public\.assert_outline_canon_coverage_current\(\)/u,
    );
    expect(migration).toMatch(
      /before update of status on public\.review_items/u,
    );
    expect(migration).toMatch(/new\.review_type <> 'OUTLINE_PROPOSAL'/u);
    expect(migration).toMatch(
      /jsonb_array_elements\(v_coverage->'routingSources'\)/u,
    );
    expect(migration).toMatch(
      /jsonb_array_elements_text\(v_coverage->'requiredOwnerIds'\)/u,
    );
    expect(migration).toMatch(/current_active_version_id::text/u);
    expect(migration).toMatch(/active_version_id::text/u);
    expect(migration).toMatch(/baseOwnerRevision/u);
    expect(migration).toMatch(/v_route_row\.id = new\.target_id/u);
    expect(migration).toMatch(/v_owner_id = new\.target_id::text/u);
    expect(migration).not.toMatch(/version_kind <> 'PROPOSAL'/u);
    expect(migration).toMatch(/for share/u);
  });

  it('locks one deterministic routing anchor instead of counting every routing index', () => {
    expect(migration).toMatch(/primaryCanonRouting/u);
    expect(migration).toMatch(/canon\/index_tra_cuu_source\.md/u);
    expect(migration).toMatch(/limit 1\s+for share/u);
    expect(migration).not.toMatch(/v_route_count <> jsonb_array_length/u);
  });

  it('rejects incomplete, missing-route, or stale evidence with structured guard codes', () => {
    expect(migration).toMatch(/raise exception 'CANON_COVERAGE_INCOMPLETE'/u);
    expect(migration).toMatch(
      /raise exception 'CANON_ROUTING_SOURCE_NOT_FOUND'/u,
    );
    expect(migration).toMatch(/raise exception 'CANON_COVERAGE_STALE'/u);
    expect(migration).toMatch(
      /revoke execute on function public\.assert_outline_canon_coverage_current\(\)[\s\S]*?from public, anon, authenticated/u,
    );
  });
});
