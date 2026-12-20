import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/105_indexed_motif_retrieval_taxonomy.sql',
  ),
  'utf8',
);

describe('indexed motif taxonomy migration', () => {
  it('classifies motifs from primary semantic fields instead of the full description payload', () => {
    expect(migration).toContain('v_primary_text');
    expect(migration).toMatch(
      /coalesce\(p_payload->>'name',[\s\S]+coalesce\(p_payload->>'summary'/u,
    );
    expect(migration).toMatch(
      /if p_table = 'story_motifs'[\s\S]+v_primary_text/u,
    );
    expect(migration).not.toMatch(
      /if p_table = 'story_motifs'[\s\S]{0,120}v_text\s*~/u,
    );
  });

  it('keeps explicit taxonomy authoritative and guards community-vs-sect classification', () => {
    expect(migration).toMatch(/v_current <> ''[\s\S]+return v_current;/u);
    expect(migration).toContain("return 'motif.faction.community'");
    expect(migration).toContain('MOTIF_COMMUNITY_TAXONOMY_REGRESSION');
    expect(migration).toContain('MOTIF_EXPLICIT_TAXONOMY_REGRESSION');
    expect(migration).toContain('ví dụ tiểu tông môn');
  });
});
