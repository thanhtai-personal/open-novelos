import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/065_author_review_rebase_revision.sql',
  ),
  'utf8',
);

describe('author review rebase migration', () => {
  it('rebases stale document and entity reviews onto the locked current owner revision', () => {
    expect(migration).toMatch(
      /v_review\.status not in \('PENDING_REVIEW', 'STALE'\)/u,
    );
    expect(migration).toMatch(/select \* into v_document[\s\S]*?for update/u);
    expect(migration).toMatch(/select \* into v_entity[\s\S]*?for update/u);
    expect(migration).toMatch(
      /base_owner_revision[\s\S]*?v_document\.sync_revision/u,
    );
    expect(migration).toMatch(
      /base_owner_revision[\s\S]*?v_entity\.sync_revision/u,
    );
    expect(migration).toMatch(
      /version_kind, status[\s\S]*?'PROPOSAL', 'PENDING_REVIEW'/u,
    );
    expect(migration).toMatch(
      /target_version_id = v_new_doc\.id, status = 'PENDING_REVIEW'/u,
    );
    expect(migration).toMatch(
      /target_version_id = v_new_entity\.id, status = 'PENDING_REVIEW'/u,
    );
  });
});
