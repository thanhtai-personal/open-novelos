import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/067_outline_refinement_edges.sql',
  ),
  'utf8',
);

describe('outline refinement edge migration', () => {
  it('persists exact document/version/stable-node identities for cross-level refinements', () => {
    expect(migration).toMatch(
      /create table if not exists public\.outline_refinement_edges/u,
    );
    for (const column of [
      'project_id',
      'review_id',
      'parent_document_id',
      'parent_version_id',
      'parent_stable_id',
      'child_document_id',
      'child_version_id',
      'child_stable_id',
      'parent_resolution_level',
      'child_resolution_level',
      'parent_owner_revision',
      'status',
    ]) {
      expect(migration).toMatch(new RegExp(`\\b${column}\\b`, 'u'));
    }
    expect(migration).toMatch(
      /child_resolution_level\s*=\s*parent_resolution_level\s*\+\s*1/u,
    );
    expect(migration).toMatch(/sourceVersionId/u);
  });

  it('captures edges atomically from review proposals, backfills existing rows, and mirrors review state', () => {
    expect(migration).toMatch(
      /create or replace function public\.capture_outline_refinement_edges/u,
    );
    expect(migration).toMatch(/after insert on public\.review_items/u);
    expect(migration).toMatch(
      /for v_review in[\s\S]*?capture_outline_refinement_edges\(v_review\.id\)/u,
    );
    expect(migration).toMatch(
      /after update of target_version_id, status on public\.review_items/u,
    );
    expect(migration).toMatch(/set status = case new\.status/u);
  });

  it('fails closed on missing or malformed resolution metadata instead of silently admitting unverified edges', () => {
    expect(migration).toMatch(
      /v_child_level is null or v_child_level not between 2 and 5/u,
    );
    expect(migration).toMatch(
      /jsonb_typeof\(v_child_version\.content_json->'outlineUnits'\) is distinct from 'array'/u,
    );
    expect(migration).toMatch(
      /v_parent_level is distinct from v_child_level - 1/u,
    );
    expect(migration).toMatch(
      /v_parent_resolution_level is distinct from v_parent_level/u,
    );
    expect(migration).toMatch(/v_parent_document_count <> 1/u);
  });

  it('revalidates child lineage when its parent changes or an approved parent proposal becomes active', () => {
    expect(migration).toMatch(
      /create or replace function public\.revalidate_outline_refinement_edges_after_parent_change/u,
    );
    expect(migration).toMatch(
      /parent_owner_revision is distinct from new\.sync_revision/u,
    );
    expect(migration).toMatch(
      /after update of sync_revision, current_active_version_id on public\.story_documents/u,
    );
    expect(migration).toMatch(
      /new\.status = 'APPROVED'[\s\S]*?parent_version_id = new\.target_version_id/u,
    );
    expect(migration).toMatch(/parent_version_id = v_parent_version\.id/u);
    expect(migration).toMatch(
      /status = \([\s\S]*?select child_review\.status[\s\S]*?parent_version_id = v_parent_version\.id/u,
    );
  });

  it('restricts edge rows to the trusted server role', () => {
    expect(migration).toMatch(
      /alter table public\.outline_refinement_edges enable row level security/u,
    );
    expect(migration).toMatch(
      /revoke all on table public\.outline_refinement_edges from public, anon, authenticated/u,
    );
    expect(migration).toMatch(
      /grant select, insert, update, delete on table public\.outline_refinement_edges to service_role/u,
    );
  });
});
