import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/161_current_story_graph_nodes_exclude_deleted_owners.sql',
  ),
  'utf8',
);

describe('current Story Graph node liveness migration', () => {
  it('filters source-backed graph nodes through their current owner rows before pagination', () => {
    expect(migration).toMatch(
      /create or replace function public\.novelos_current_story_graph_nodes\([\s\S]*?returns setof public\.story_graph_nodes/u,
    );
    expect(migration).toMatch(/snapshot\.status = 'ACTIVE'/u);
    expect(migration).toMatch(/snapshot\.project_id = p_project_id/u);
    expect(migration).toMatch(/novelos_story_graph_node_owner_is_live/u);
    for (const table of [
      'story_documents',
      'story_entities',
      'story_ideas',
      'story_motifs',
      'story_skills',
      'story_styles',
    ]) {
      expect(migration).toContain(`public.${table}`);
    }
    expect(migration).toMatch(/sync_deleted_at is null/u);
    expect(migration).toMatch(
      /not in \('DOCUMENT', 'ENTITY', 'IDEA', 'MOTIF', 'SKILL', 'STYLE'\)/u,
    );
    expect(migration).toMatch(/v_owner_id !~ '[^']*'/u);
    expect(migration).toMatch(/return false;/u);
  });

  it('keeps deleted data opt-in by restricting the active-graph read RPC to service role', () => {
    expect(migration).toMatch(
      /revoke all on function public\.novelos_current_story_graph_nodes\(uuid, uuid\)[\s\S]*?from public, anon, authenticated/u,
    );
    expect(migration).toMatch(
      /grant execute on function public\.novelos_current_story_graph_nodes\(uuid, uuid\)[\s\S]*?to service_role/u,
    );
    expect(migration).toMatch(/dedicated trash\/restore paths/u);
  });
});
