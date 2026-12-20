import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/169_active_outline_version_liveness.sql',
  ),
  'utf8',
);

describe('active outline version liveness migration', () => {
  it('filters stale approved outline versions before graph pagination', () => {
    expect(migration).toMatch(
      /create or replace function public\.novelos_current_story_graph_nodes\([\s\S]*?returns setof public\.story_graph_nodes/u,
    );
    expect(migration).toContain('current_active_version_id');
    expect(migration).toContain('active_version.document_id = owner_row.id');
    expect(migration).toContain('cloud-outline-current');
    expect(migration).toContain('local-workspace-current-outline');
    expect(migration).toMatch(/node\.kind <> 'outline'/u);
    expect(migration).toMatch(/novelos_story_graph_node_owner_is_live/u);
    expect(migration).toMatch(
      /active_version\.id::text = coalesce\([\s\S]*?node\.provenance_json->>'versionId'[\s\S]*?node\.data_json->>'versionId'/u,
    );
  });

  it('keeps active graph reads restricted to the service role', () => {
    expect(migration).toMatch(
      /revoke all on function public\.novelos_current_story_graph_nodes\(uuid, uuid\)[\s\S]*?from public, anon, authenticated/u,
    );
    expect(migration).toMatch(
      /grant execute on function public\.novelos_current_story_graph_nodes\(uuid, uuid\)[\s\S]*?to service_role/u,
    );
  });
});
