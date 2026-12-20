import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('NovelOS workflow enforcement wiring', () => {
  const novelosRoot = join(__dirname, '../../../..');

  it('keeps the orchestration guide out of creative stage authority', () => {
    const catalog = readFileSync(
      join(novelosRoot, 'engine/lib/skill-catalog.mjs'),
      'utf8',
    );
    expect(catalog).toContain("row.name!=='novelos-skill-orchestration-guide'");
    expect(catalog).toContain("taskType==='skill_update'");
  });

  it('makes prose review advisory for author-directed RAW in GPT config', () => {
    const instructions = readFileSync(
      join(novelosRoot, 'docs/GPTs/templates/Instruction.template.md'),
      'utf8',
    );
    expect(instructions).toContain('authorDirection.skippedSteps');
    expect(instructions).toContain('lưu RAW ngay');
    expect(instructions).toContain('chưa review');
    expect(instructions).toContain('novelos-skill-orchestration-guide');
    expect(instructions).toContain('không');
  });

  it('uses the shared advisory contract across AI clients', () => {
    const instructions = readFileSync(
      join(novelosRoot, 'docs/GPTs/templates/Instruction.template.md'),
      'utf8',
    );
    expect(instructions).toContain('prepareStoryContext.workflowContract');
    expect(instructions).toContain('next steps are advisory');
    expect(instructions).toContain('Adaptive outline 1..N');
    expect(instructions).toContain('Reuse before invent');
    expect(instructions).toContain('Major named-event verification');
  });

  it('invalidates downstream artifacts for pointer changes and in-place owner edits', () => {
    const migration = readFileSync(
      join(
        novelosRoot,
        'server/database/migrations/057_story_workflow_downstream_invalidation.sql',
      ),
      'utf8',
    );
    expect(migration).toContain(
      'story_documents_invalidate_workflow_downstream',
    );
    expect(migration).toContain(
      'story_document_versions_invalidate_workflow_downstream',
    );
    expect(migration).toContain(
      'story_entities_invalidate_workflow_downstream',
    );
    expect(migration).toContain(
      'story_entity_versions_invalidate_workflow_downstream',
    );
    expect(migration).toContain(
      "d.document_type in ('SCENE_PLAN', 'PUBLICATION_PACKAGE')",
    );
  });
});
