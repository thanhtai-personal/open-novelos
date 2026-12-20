import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService owner revision guards', () => {
  it('ties reconstructed outline evidence to an imported original chapter', async () => {
    const { service, records } = createService();
    const chapterDocumentId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
    const originalVersionId = 'fcd857e9-5097-5b89-802e-e23bac131e63';
    records.getDocumentVersion.mockResolvedValue({
      document: {
        id: chapterDocumentId,
        document_type: 'CHAPTER',
        metadata_json: { importOriginalVersionId: originalVersionId },
      },
      version: {
        id: originalVersionId,
        version_kind: 'RELEASE',
        created_by_type: 'IMPORT',
        content_md: 'The gate opened before sunrise.',
      },
    });
    const citation = {
      chapterDocumentId,
      originalVersionId,
      excerpt: 'gate opened before sunrise',
      claimKind: 'EXPLICIT_FACT' as const,
    };
    await service.createOutline('project-1', 'reverse-outline-evidence', {
      ...baseDto,
      contentJson: {
        ...baseDto.contentJson,
        reverseEvidence: [
          { evidenceStatus: 'SOURCE_MATCHED', excerpt: 'invented' },
        ],
      },
      reverseEvidence: [citation],
    });
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          reverseEvidence: [
            expect.objectContaining({
              ...citation,
              evidenceStatus: 'SOURCE_MATCHED',
              interpretationStatus: 'UNVERIFIED',
            }),
          ],
        }),
      }),
    );
    records.createDocumentProposal.mockClear();
    await expect(
      service.createOutline('project-1', 'false-outline-evidence', {
        ...baseDto,
        reverseEvidence: [{ ...citation, excerpt: 'The gate stayed closed' }],
      }),
    ).rejects.toMatchObject({ response: { code: 'REVERSE_EVIDENCE_INVALID' } });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('keeps import-first canon evidence tied to the unchanged original version', async () => {
    const { service, records } = createService();
    const chapterDocumentId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
    const originalVersionId = 'fcd857e9-5097-5b89-802e-e23bac131e63';
    records.getDocumentVersion.mockResolvedValue({
      document: {
        id: chapterDocumentId,
        document_type: 'CHAPTER',
        metadata_json: { importOriginalVersionId: originalVersionId },
      },
      version: {
        id: originalVersionId,
        version_kind: 'RELEASE',
        created_by_type: 'IMPORT',
        content_md: 'The witness saw the gate open.',
      },
    });
    const citation = {
      chapterDocumentId,
      originalVersionId,
      excerpt: 'saw the gate open',
      claimKind: 'CHARACTER_CLAIM' as const,
    };
    const input = {
      targetId: 'gate-event',
      title: 'Gate',
      reason: 'Reconstruct',
      proposedContentMd: 'A witness claims the gate opened.',
      knowledgeVersion: 'kv_7',
      reverseEvidence: [citation],
    };

    await service.createCanon('project-1', 'evidence-valid', input);
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: {
          reverseEvidence: [
            expect.objectContaining({
              ...citation,
              evidenceStatus: 'SOURCE_MATCHED',
              interpretationStatus: 'UNVERIFIED',
            }),
          ],
        },
      }),
    );
    records.createDocumentProposal.mockClear();
    await expect(
      service.createCanon('project-1', 'evidence-false', {
        ...input,
        reverseEvidence: [{ ...citation, excerpt: 'The gate never opened' }],
      }),
    ).rejects.toMatchObject({ response: { code: 'REVERSE_EVIDENCE_INVALID' } });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('does not accept a self-declared citation inside proposedData', async () => {
    const { service, records } = createService();
    await service.createCanon('project-1', 'evidence-unchecked', {
      targetId: 'gate-event',
      title: 'Gate',
      reason: 'Reconstruct',
      proposedContentMd: 'A gate opened.',
      knowledgeVersion: 'kv_7',
      proposedData: { reverseEvidence: [{ evidenceStatus: 'SOURCE_MATCHED' }] },
    });
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: {},
      }),
    );
  });

  it('revises a character-reference registry in place without creating a CANON duplicate', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'registry-id',
        document_type: 'CHARACTER_REFERENCE',
        slug: 'huyen-nguyen-cast',
        sync_revision: 8,
        metadata_json: { sourcePath: 'characters/huyen-nguyen-cast.md' },
      },
      version: { id: 'working-registry-version', version_number: 1 },
    });

    await expect(
      service.createCanon('project-1', 'rename-reference-registry', {
        targetId: 'registry-id',
        title: 'Cổ nguyên giới — nhân vật',
        reason: 'Rename the setting without changing the registry identity.',
        proposedContentMd: '# Cổ nguyên giới — nhân vật',
        baseVersionId: 'working-registry-version',
        baseOwnerRevision: 8,
        knowledgeVersion: 'kv_7',
      }),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        documentType: 'CHARACTER_REFERENCE',
        slug: 'huyen-nguyen-cast',
        baseVersionId: 'working-registry-version',
        baseOwnerRevision: 8,
        metadata: expect.objectContaining({
          externalId: 'registry-id',
          sourcePath: 'characters/huyen-nguyen-cast.md',
        }),
      }),
    );
  });

  it('rejects canon proposals targeting chapters instead of changing their owner type', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'chapter-id',
        document_type: 'CHAPTER',
        slug: 'chapter-one',
        sync_revision: 3,
        metadata_json: {},
      },
      version: { id: 'chapter-version', version_number: 1 },
    });

    await expect(
      service.createCanon('project-1', 'invalid-chapter-canon-proposal', {
        targetId: 'chapter-id',
        title: 'Chapter one',
        reason: 'Wrong operation for chapter content.',
        proposedContentMd: '# Chapter one',
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 3,
        knowledgeVersion: 'kv_7',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('rejects a stale proposal even when the mutable WORKING version UUID is unchanged', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'doc-1',
        sync_revision: 15,
        slug: 'canon-owner',
        metadata_json: {},
      },
      version: { id: 'working-stable-id', version_number: 2 },
    });

    await expect(
      service.createCanon('project-1', 'canon-stale', {
        targetId: 'canon-owner',
        title: 'Owner',
        reason: 'Update the owner record.',
        proposedContentMd: '# Updated',
        baseVersionId: 'working-stable-id',
        baseOwnerRevision: 14,
        knowledgeVersion: 'kv_7',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'STALE_PROPOSAL' }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('passes the exact owner revision to the transactional proposal writer', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'doc-1',
        sync_revision: 15,
        slug: 'canon-owner',
        metadata_json: {},
      },
      version: { id: 'working-stable-id', version_number: 2 },
    });

    await service.createCanon('project-1', 'canon-current', {
      targetId: 'canon-owner',
      title: 'Owner',
      reason: 'Update the owner record.',
      proposedContentMd: '# Updated',
      baseVersionId: 'working-stable-id',
      baseOwnerRevision: 15,
      knowledgeVersion: 'kv_7',
    });

    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersionId: 'working-stable-id',
        baseOwnerRevision: 15,
      }),
    );
  });
});
