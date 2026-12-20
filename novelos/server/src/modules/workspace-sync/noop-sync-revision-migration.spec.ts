import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const contentRevisionMigration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/070_approved_document_edit_revision_tracking.sql',
  ),
  'utf8',
);

describe('no-op sync revision migration', () => {
  it('does not advance owner revisions when only the timestamp changes', () => {
    expect(contentRevisionMigration).toMatch(
      /create or replace function public\.bump_story_sync_revision\(\)/u,
    );
    expect(contentRevisionMigration).toMatch(
      /to_jsonb\(new\)\s*-\s*'sync_revision'\s*-\s*'updated_at'[\s\S]*?to_jsonb\(old\)\s*-\s*'sync_revision'\s*-\s*'updated_at'/u,
    );
    expect(contentRevisionMigration).toMatch(
      /new\.sync_revision := old\.sync_revision;[\s\S]*?end if;/u,
    );
  });

  it('keeps revision increments for real owner-row changes', () => {
    expect(contentRevisionMigration).toMatch(
      /new\.sync_revision := old\.sync_revision \+ 1;/u,
    );
  });

  it('ignores automatic updated_at changes but preserves explicit content revisions', () => {
    expect(contentRevisionMigration).toMatch(
      /to_jsonb\(new\)\s*-\s*'sync_revision'\s*-\s*'updated_at'/u,
    );
    expect(contentRevisionMigration).toMatch(
      /new\.sync_revision > old\.sync_revision/u,
    );
  });

  it('advances document and entity owner revisions only when active WORKING content changes', () => {
    expect(contentRevisionMigration).toMatch(
      /new\.version_kind <> 'WORKING'[\s\S]*?new\.content_md is not distinct from old\.content_md[\s\S]*?new\.content_json is not distinct from old\.content_json/u,
    );
    expect(contentRevisionMigration).toMatch(
      /update public\.story_documents[\s\S]*?current_active_version_id = new\.id/u,
    );
    expect(contentRevisionMigration).toMatch(
      /update public\.story_entities[\s\S]*?active_version_id = new\.id/u,
    );
  });
});
