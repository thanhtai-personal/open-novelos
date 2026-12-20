import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('AI outline graph links migration', () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/108_ai_outline_graph_links.sql',
    ),
    'utf8',
  );

  it('captures structured node-owner links and requires one link per outline unit', () => {
    expect(migration).toContain(
      'create table if not exists public.outline_graph_links',
    );
    expect(migration).toMatch(
      /jsonb_array_length\(v_unit->'references'\) = 0[\s\S]+OUTLINE_GRAPH_LINK_REQUIRED/u,
    );
    expect(migration).toMatch(
      /v_captured_link_count <> v_expected_link_count/u,
    );
    expect(migration).toContain('capture_outline_graph_links_on_review_insert');
    expect(migration).toContain("outlineGraphLinksPolicyVersion' <> '1'");
  });

  it('blocks stale owners and remaps graph node IDs only through a stable owner path', () => {
    expect(migration).toMatch(
      /v_live_version_id is distinct from v_link\.owner_version_id/u,
    );
    expect(migration).toContain("raise exception 'OUTLINE_GRAPH_LINK_STALE'");
    expect(migration).toContain("'OWNER_STABLE_GRAPH_REMAP'");
    expect(migration).toContain('owner_source_path');
  });

  it('updates link lifecycle on approval and exposes effective retrieval references', () => {
    expect(migration).toContain(
      'refresh_outline_graph_links_after_review_update',
    );
    expect(migration).toContain('story_outline_effective_graph_refs');
    expect(migration).toMatch(/when 'APPROVED' then 'APPROVED'/u);
  });

  it('adds a reviewable project motif creation path for AI outline gaps', () => {
    expect(migration).toContain('create_story_motif_proposal');
    expect(migration).toContain("'MOTIF_PROPOSAL'");
    expect(migration).toContain("raise exception 'MOTIF_REUSE_REQUIRED:%'");
  });
});
