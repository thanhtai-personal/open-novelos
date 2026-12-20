import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migrationPath = join(
  __dirname,
  '../../../database/migrations/131_chapter_working_version_selection.sql',
);

describe('chapter version selection migration', () => {
  const migration = () => readFileSync(migrationPath, 'utf8');

  it('allocates the next author version after every chapter branch version', () => {
    expect(migration()).toMatch(
      /select coalesce\(max\(version_number\), 0\) \+ 1 into v_next[\s\S]*?where document_id = v_document\.id/u,
    );
  });

  it('forks a selected chapter Raw or release into a new active Working copy', () => {
    const sql = migration();
    expect(sql).toMatch(
      /v_document\.document_type = 'CHAPTER'[\s\S]*?v_selected\.version_kind not in \('RAW', 'APPROVED', 'PUBLIC', 'RELEASE'\)/u,
    );
    expect(sql).toMatch(
      /where id = p_version_id and document_id = v_document\.id for update/u,
    );
    expect(sql).toMatch(
      /if v_current\.id is not null and v_current\.version_kind = 'WORKING' then[\s\S]*?set version_kind = 'RELEASE'/u,
    );
    expect(sql).toMatch(
      /v_selected\.content_md[\s\S]*?v_selected\.content_json[\s\S]*?v_selected\.id/u,
    );
    expect(sql).toMatch(/current_active_version_id = v_new\.id/u);
    expect(sql).not.toMatch(/set current_raw_version_id\s*=/u);
    expect(sql).not.toMatch(/set current_approved_version_id\s*=/u);
    expect(sql).not.toMatch(/set current_public_version_id\s*=/u);
  });
});
