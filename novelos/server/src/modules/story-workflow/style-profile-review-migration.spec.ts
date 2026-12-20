import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('project Style Profile review workflow', () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/179_project_style_profile_review_workflow.sql',
    ),
    'utf8',
  );
  const selectionMigration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/178_project_style_profile_selection.sql',
    ),
    'utf8',
  );
  const resources = readFileSync(
    resolve(
      process.cwd(),
      'src/modules/story-workflow/infrastructure/data-access/story-resources.data-access.ts',
    ),
    'utf8',
  );

  it('stores Style Profile changes in the existing review_items workflow', () => {
    expect(migration).toContain(
      "target_type in ('DOCUMENT','ENTITY','IDEA','MOTIF','STYLE')",
    );
    expect(migration).toContain("'STYLE_PROFILE_UPDATE'");
    expect(migration).toContain('proposal_json');
    expect(migration).toContain('base_target_revision');
    expect(migration).toContain('create_project_style_review');
  });

  it('guards approval by the exact active profile revision and existing session grant', () => {
    expect(migration).toContain("permission_row.permission = 'review.approve'");
    expect(migration).toContain(
      'permission_row.oauth_client_id = p_oauth_client_id',
    );
    expect(migration).toContain(
      'permission_row.chat_session_hash = p_chat_session_hash',
    );
    expect(migration).toContain('permission_row.expires_at > now()');
    expect(migration).toContain(
      'v_style.sync_revision <> v_review.base_target_revision',
    );
    expect(migration).toContain('STALE_PROPOSAL');
    expect(migration).toContain("permission_row.permission = 'review.reject'");
  });

  it('selects one project profile atomically and verifies the persisted selection', () => {
    expect(selectionMigration).toContain('pg_advisory_xact_lock');
    expect(selectionMigration).toContain("resource_kind = 'STYLE_PROFILE'");
    expect(selectionMigration).toContain("'{activeForProject}'");
    expect(resources).toContain("rpc('select_project_story_style'");
    for (const preset of [
      'epic-mythic',
      'satisfying-progression',
      'strategic-intrigue',
      'warm-ensemble',
      'dark-survival',
    ]) {
      expect(resources).toContain(`builtin-style-profile:${preset}`);
    }
  });
});
