import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateEntityProposalDto } from '@server/root/modules/story-workflow/dto/create-entity-proposal.dto';

function dto(overrides: Partial<CreateEntityProposalDto> = {}) {
  return Object.assign(new CreateEntityProposalDto(), {
    entityType: 'CHARACTER',
    targetEntityId: 'an-ninh',
    canonicalName: 'An Ninh',
    reason: 'Update character owner state',
    knowledgeVersion: 'kv_12',
    ...overrides,
  });
}

describe('CreateEntityProposalDto', () => {
  it('accepts structured proposedData', async () => {
    expect(
      await validate(dto({ proposedData: { role: 'protagonist' } })),
    ).toHaveLength(0);
  });

  it('accepts markdown-only entity proposals', async () => {
    expect(
      await validate(
        dto({ proposedContentMd: '# An Ninh\n\nCharacter owner notes.' }),
      ),
    ).toHaveLength(0);
  });

  it('rejects proposals with neither structured data nor markdown', async () => {
    const errors = await validate(dto());
    expect(errors.some((error) => error.property === 'proposedData')).toBe(
      true,
    );
  });

  it('rejects a non-object proposedData even when supplied', async () => {
    const input = dto();
    (input as unknown as { proposedData: unknown }).proposedData =
      'not-an-object';
    const errors = await validate(input);
    expect(errors.some((error) => error.property === 'proposedData')).toBe(
      true,
    );
  });
});
