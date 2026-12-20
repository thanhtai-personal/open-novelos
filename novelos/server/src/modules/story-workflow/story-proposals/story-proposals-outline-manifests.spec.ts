import {
  createService,
  baseDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService structured outline proposal', () => {
  it('warns when the graph is unavailable without blocking an unlinked outline', async () => {
    const { service } = createService();

    await expect(
      service.validateOutlineCandidate('project-1', baseDto as never, {
        chatSessionHash: 'session-hash',
        oauthClientId: 'client-1',
      }),
    ).resolves.toMatchObject({
      valid: true,
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'GRAPH_COVERAGE_STALE' }),
      ]),
    });
  });

  it('inherits verification manifests from the exact prior version of the same outline', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'outline-document',
        slug: 'active-outline',
        sync_revision: 9,
        metadata_json: { sourcePath: 'outlines/active-outline.md' },
      },
      version: { id: 'current-version', status: 'APPROVED' },
    } as never);
    records.getDocumentVersion.mockResolvedValue({
      document: { id: 'outline-document', document_type: 'ARC_OUTLINE' },
      version: { id: 'prior-version', content_json: baseDto.contentJson },
    } as never);

    await expect(
      service.createOutline('project-1', 'outline-inherit-manifest', {
        ...baseDto,
        baseVersionId: 'current-version',
        baseOwnerRevision: 9,
        inheritValidationManifestFrom: 'prior-version',
        contentJson: { outlineUnits: baseDto.outlineUnits },
      } as never),
    ).resolves.toMatchObject({ status: 'PENDING_REVIEW' });

    expect(records.getDocumentVersion).toHaveBeenCalledWith(
      'project-1',
      'prior-version',
    );
    expect(records.createDocumentProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          canonCoverage: baseDto.contentJson.canonCoverage,
        }),
      }),
    );
  });

  it('revalidates inherited routing snapshots and requests only changed sources again', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'outline-document',
        slug: 'active-outline',
        sync_revision: 9,
        metadata_json: { sourcePath: 'outlines/active-outline.md' },
      },
      version: { id: 'current-version', status: 'APPROVED' },
    } as never);
    records.getDocumentVersion.mockResolvedValue({
      document: { id: 'outline-document', document_type: 'ARC_OUTLINE' },
      version: { id: 'prior-version', content_json: baseDto.contentJson },
    } as never);
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 8,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-inherit-stale', {
        ...baseDto,
        baseVersionId: 'current-version',
        baseOwnerRevision: 9,
        inheritValidationManifestFrom: 'prior-version',
        contentJson: { outlineUnits: baseDto.outlineUnits },
      } as never),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'CANON_COVERAGE_STALE' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('returns the detected major event and matching live owner candidates', async () => {
    const { service, records } = createService();
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 7,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
      {
        document: {
          id: 'event-owner',
          sync_revision: 4,
          document_type: 'CANON',
          slug: 'thien-nam-dai-hoi',
          title: 'Thiên Nam Đại Hội',
          metadata_json: { sourcePath: 'canon/events/thien-nam-dai-hoi.md' },
        },
        version: {
          id: 'event-owner-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: 'Quy tắc Thiên Nam Đại Hội.',
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-event-owner', {
        ...baseDto,
        contentMd: '# Dàn ý\n\nTurn: Thiên Nam Đại Hội đổi luật.',
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'MAJOR_EVENT_OWNER_NOT_VERIFIED',
          details: expect.objectContaining({
            missing: [
              {
                event: 'Thiên Nam Đại Hội',
                detectedFrom: 'contentMd',
                candidateOwners: expect.arrayContaining([
                  expect.objectContaining({
                    documentId: 'event-owner',
                    sourcePath: 'canon/events/thien-nam-dai-hoi.md',
                  }),
                ]),
              },
            ],
          }),
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('returns a Cloud search step instead of guessing when no live event owner matches', async () => {
    const { service, records } = createService();
    await expect(
      service.createOutline('project-1', 'outline-event-missing', {
        ...baseDto,
        contentMd: '# Dàn ý\n\nTurn: Huyền Thiên Đại Tế làm đổi cục diện.',
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'MAJOR_EVENT_OWNER_NOT_VERIFIED',
          details: expect.objectContaining({
            missing: expect.arrayContaining([
              expect.objectContaining({
                event: 'Huyền Thiên Đại Tế',
                candidateOwners: [],
              }),
            ]),
            suggestedOperations: [
              { type: 'searchStoryKnowledge', query: 'Huyền Thiên Đại Tế' },
            ],
          }),
        }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('keeps an outline proposal reviewable without a complete canon coverage manifest', async () => {
    const { service, records } = createService();

    await expect(
      service.createOutline('project-1', 'outline-no-coverage', {
        ...baseDto,
        contentJson: undefined,
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'CANON_COVERAGE_INCOMPLETE' }),
      ]),
    });

    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('warns when a routing owner changed after it was read', async () => {
    const { service, records } = createService();
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 8,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-stale-route', baseDto),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'CANON_COVERAGE_STALE' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });

  it('requires read evidence for every declared canon owner', async () => {
    const { service, records } = createService();
    records.listActiveDocuments.mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 7,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
      {
        document: {
          id: 'character-owner',
          sync_revision: 11,
          document_type: 'CHARACTER_REFERENCE',
          slug: 'hero',
          title: 'Hero',
          metadata_json: { sourcePath: 'characters/hero.md' },
        },
        version: {
          id: 'character-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
    ] as never);

    await expect(
      service.createOutline('project-1', 'outline-missing-owner-read', {
        ...baseDto,
        contentJson: {
          ...baseDto.contentJson,
          canonCoverage: {
            ...baseDto.contentJson.canonCoverage,
            requiredOwnerIds: ['character-owner'],
            missingOwnerIds: ['character-owner'],
          },
        },
      }),
    ).resolves.toMatchObject({
      warnings: expect.arrayContaining([
        expect.objectContaining({ code: 'CANON_COVERAGE_INCOMPLETE' }),
      ]),
    });
    expect(records.createDocumentProposal).toHaveBeenCalledTimes(1);
  });
});
