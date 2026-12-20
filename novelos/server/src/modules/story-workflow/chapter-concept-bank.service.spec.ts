import { ChapterConceptBankService } from '@server/root/modules/story-workflow/chapter-concept-bank.service';

describe('ChapterConceptBankService', () => {
  const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';
  const chapterId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
  const bankId = 'fcd857e9-5097-5b89-802e-e23bac131e63';

  function setup() {
    const chapter = {
      document: {
        id: chapterId,
        sync_revision: 8,
        approved_revision: 4,
        document_type: 'CHAPTER',
        slug: 'chapter-8',
        title: 'Chương 8',
        current_active_version_id: 'chapter-v8',
        current_approved_version_id: 'chapter-v8',
        metadata_json: { chapterNumber: 8 },
      },
      version: {
        id: 'chapter-v8',
        version_kind: 'APPROVED',
        status: 'APPROVED',
        content_md: 'Tam Sơn nhìn Huyền Ấn. Tân Cơ cũng bắt đầu vận chuyển.',
      },
    };
    const bank = {
      document: {
        id: bankId,
        sync_revision: 3,
        approved_revision: 0,
        document_type: 'STYLE_GUIDE',
        slug: 'concept-bank',
        title: 'Ngân hàng Khái niệm & Từ vựng',
        current_active_version_id: 'bank-v2',
        current_approved_version_id: null,
        metadata_json: {},
      },
      version: {
        id: 'bank-v2',
        status: 'APPROVED',
        content_md:
          '# Ngân hàng\n\n**Trạng thái:** RETRIEVAL INDEX\n\n### Huyền Ấn\n- Owner: 041.',
      },
    };
    const records = {
      getDocument: jest.fn().mockResolvedValue(chapter),
      getCreativeChapter: jest.fn().mockResolvedValue({
        ...chapter,
        source: { branch: 'EDIT', provisional: true },
      }),
      listActiveDocuments: jest.fn().mockResolvedValue([chapter, bank]),
    };
    const context = {
      search: jest
        .fn()
        .mockImplementation((_projectId: string, dto: { query: string }) =>
          Promise.resolve({
            knowledgeVersion: 'kv_9',
            results:
              dto.query === 'Tân Cơ'
                ? [
                    {
                      kind: 'DOCUMENT',
                      id: 'owner-041',
                      type: 'CANON',
                      status: 'APPROVED',
                      authority: 'ACTIVE_CANON',
                      sourcePath: 'canon/041.md',
                      version: 1,
                      title: '041 — Tân Cơ',
                      excerpt: 'Tân Cơ là...',
                      relatedIds: [],
                      relevanceScore: 10,
                    },
                  ]
                : [],
          }),
        ),
    };
    return {
      records,
      context,
      service: new ChapterConceptBankService(
        records as never,
        context as never,
      ),
    };
  }

  it('dedupes indexed terms and requires owner verification for new terms', async () => {
    const { service, context } = setup();
    const result = await service.review(projectId, {
      chapterId,
      candidates: ['Huyền Ấn', 'Tân Cơ', '  Tân   Cơ  '],
    });
    expect(result.conceptBank).toMatchObject({
      id: bankId,
      versionId: 'bank-v2',
      baseOwnerRevision: 3,
    });
    expect(result.candidates).toEqual([
      expect.objectContaining({
        term: 'Huyền Ấn',
        alreadyIndexed: true,
        disposition: 'SKIP_DUPLICATE',
      }),
      expect.objectContaining({
        term: 'Tân Cơ',
        alreadyIndexed: false,
        disposition: 'VERIFY_OWNER',
        ownerCandidates: [
          expect.objectContaining({ id: 'owner-041', type: 'CANON' }),
        ],
      }),
    ]);
    expect(context.search).toHaveBeenCalledTimes(2);
    expect(result.policy.exactOwnerReadRequiredBeforeStyleGuideRevision).toBe(
      true,
    );
  });

  it('keeps an unowned prose term out of the concept bank', async () => {
    const { service, context } = setup();
    context.search.mockResolvedValue({ knowledgeVersion: 'kv_9', results: [] });
    const result = await service.review(projectId, {
      chapterId,
      candidates: ['Từ chỉ xuất hiện một lần'],
    });
    expect(result.candidates[0]).toMatchObject({
      disposition: 'NEEDS_OWNER',
      ownerCandidates: [],
      alreadyIndexed: false,
    });
  });

  it('reviews a RAW chapter selected by the creative source resolver', async () => {
    const { service, records } = setup();
    records.getDocument.mockResolvedValueOnce({
      document: { id: chapterId, document_type: 'CHAPTER', sync_revision: 9 },
      version: {
        id: 'raw-v1',
        version_kind: 'RAW',
        status: 'RAW',
        content_md: 'Draft',
      },
      source: { branch: 'RAW', provisional: true },
    });
    await expect(
      service.review(projectId, { chapterId, candidates: ['Tân Cơ'] }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });
  });

  it('rejects a legacy Working chapter mislabeled as Approved', async () => {
    const { service, records } = setup();
    records.getDocument.mockResolvedValueOnce({
      document: {
        id: chapterId,
        document_type: 'CHAPTER',
        current_approved_version_id: null,
      },
      version: {
        id: 'legacy-working',
        version_kind: 'WORKING',
        status: 'APPROVED',
        content_md: 'Unreviewed prose',
      },
    });

    await expect(
      service.review(projectId, { chapterId, candidates: ['Tân Cơ'] }),
    ).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
  });
});
