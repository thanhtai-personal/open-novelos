import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('legacy approved chapter Raw backfill', () => {
  const migration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/100_legacy_approved_chapter_raw_backfill.sql',
    ),
    'utf8',
  );

  it('clones only current Approved chapters missing Raw into an independent Raw version', () => {
    expect(migration).toMatch(/owner_row\.document_type\s*=\s*'CHAPTER'/iu);
    expect(migration).toMatch(
      /owner_row\.current_approved_version_id\s+is not null/iu,
    );
    expect(migration).toMatch(/owner_row\.current_raw_version_id\s+is null/iu);
    expect(migration).toMatch(
      /approved_version\.id\s*=\s*document_row\.current_approved_version_id/iu,
    );
    expect(migration).toMatch(
      /approved_version\.version_kind\s*=\s*'APPROVED'/iu,
    );
    expect(migration).toMatch(
      /'RAW'\s*,\s*'RAW'\s*,\s*approved_row\.content_md\s*,\s*approved_row\.content_json/iu,
    );
    expect(migration).toMatch(/base_version_id[\s\S]*?approved_row\.id/iu);
    expect(migration).toMatch(/current_raw_version_id\s*=\s*raw_row\.id/iu);
    expect(migration).not.toMatch(/current_approved_version_id\s*=/iu);
    expect(migration).not.toMatch(/current_public_version_id\s*=/iu);
    expect(migration).not.toMatch(/current_active_version_id\s*=/iu);
  });
});
