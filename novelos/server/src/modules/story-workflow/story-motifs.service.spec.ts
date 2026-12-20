import { StoryMotifsService } from '@server/root/modules/story-workflow/story-motifs.service';
import type { IndexedMotifRow } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resource-candidates.data-access';

function candidate(
  overrides: Partial<IndexedMotifRow> & Pick<IndexedMotifRow, 'id' | 'name'>,
): IndexedMotifRow {
  return {
    id: overrides.id,
    project_id: null,
    owner_user_id: null,
    resource_scope: 'GLOBAL',
    source_key: overrides.id,
    sync_id: `sync-${overrides.id}`,
    name: overrides.name,
    summary: overrides.summary ?? overrides.name,
    category: overrides.category ?? 'FACTION',
    status: 'ACTIVE',
    tags: overrides.tags ?? [],
    applicable_contexts: overrides.applicable_contexts ?? [],
    avoid_contexts: overrides.avoid_contexts ?? [],
    compatible_motifs: overrides.compatible_motifs ?? [],
    conflicting_motifs: overrides.conflicting_motifs ?? [],
    repetition_family: overrides.repetition_family ?? null,
    usage_count: overrides.usage_count ?? 0,
    last_used_at: overrides.last_used_at ?? null,
    overuse_warning_threshold: overrides.overuse_warning_threshold ?? 3,
    source_ref: overrides.source_ref ?? 'motifs/library.md',
    taxonomy_key: overrides.taxonomy_key ?? 'motif.faction.community',
    taxonomy_ancestors: overrides.taxonomy_ancestors ?? [
      'motif',
      'motif.faction',
      'motif.faction.community',
    ],
    index_terms: overrides.index_terms ?? [
      'cộng',
      'đồng',
      'nhỏ',
      'chuẩn',
      'mực',
      'ích',
      'kỷ',
    ],
    facet_keys: overrides.facet_keys ?? [
      'faction:community',
      'governance:informal',
      'social:norm-enforcement',
    ],
    updated_at: overrides.updated_at ?? '2026-10-04T00:00:00.000Z',
  };
}

function setup(params?: {
  motifs?: jest.Mock;
  recent?: IndexedMotifRow[];
  usage?: unknown[];
  feedback?: unknown[];
}) {
  const resources = {
    listMotifs: jest.fn(() => {
      throw new Error('FULL_MOTIF_SCAN_FORBIDDEN_IN_SEARCH');
    }),
    getMotif: jest.fn(),
    pageMotifCatalog: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    usageForMotifIds: jest.fn().mockResolvedValue([]),
    feedbackForMotifIds: jest.fn().mockResolvedValue([]),
    recordEvents: jest.fn().mockResolvedValue(undefined),
  };
  const candidates = {
    motifs: params?.motifs ?? jest.fn().mockResolvedValue([]),
    motifsByReferences: jest.fn().mockResolvedValue(params?.recent ?? []),
    usageForResources: jest.fn().mockResolvedValue(params?.usage ?? []),
    feedbackForResources: jest.fn().mockResolvedValue(params?.feedback ?? []),
  };
  const service = new StoryMotifsService(
    {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-id',
        owner_user_id: 'author-id',
      }),
    } as never,
    resources as never,
    candidates as never,
  );
  return { service, resources, candidates };
}

describe('StoryMotifsService database inventory', () => {
  it('pages by usageCount at SQL scope rather than enumerating motifs', async () => {
    const { service, resources } = setup();
    resources.pageMotifCatalog.mockResolvedValue({
      rows: [
        {
          ...candidate({
            id: 'motif-on-page-2',
            name: 'Motif ngoài trang đầu',
          }),
          canonical_id: 'MOTIF-0002',
          aliases: [],
          resource_ids: ['motif-on-page-2'],
        },
      ],
      total: 2,
    });
    const result = await service.list('project-id', {
      page: 2,
      pageSize: 1,
      sortBy: 'usageCount',
      sortOrder: 'desc',
    });
    expect(result.pagination).toEqual({
      page: 2,
      pageSize: 1,
      total: 2,
      totalPages: 2,
      hasNext: false,
    });
    expect(result.motifs.map((motif) => motif.id)).toEqual(['motif-on-page-2']);
    expect(resources.pageMotifCatalog).toHaveBeenCalledWith(
      'project-id',
      'author-id',
      expect.objectContaining({ page: 2, pageSize: 1, sortBy: 'usageCount' }),
    );
    expect(resources.listMotifs).not.toHaveBeenCalled();
    expect(resources.usageForMotifIds).toHaveBeenCalledWith('project-id', [
      'motif-on-page-2',
    ]);
  });
});

describe('StoryMotifsService indexed retrieval', () => {
  it('uses a bounded taxonomy candidate pool and never calls the full listMotifs path', async () => {
    const community = candidate({
      id: 'community',
      name: 'Bộ quy tắc ứng xử để cộng đồng nhỏ tồn tại',
      summary:
        'Cộng đồng nhỏ xử lý người ích kỷ phá chuẩn mực bằng chế tài xã hội.',
    });
    const { service, resources, candidates } = setup({
      motifs: jest
        .fn()
        .mockImplementation((_projectId, filter) =>
          Promise.resolve(
            filter.taxonomyKeys?.includes('motif.faction.community')
              ? [community]
              : [],
          ),
        ),
    });

    const result = await service.search(
      'project-id',
      'cộng đồng nhỏ xử lý người ích kỷ phá chuẩn mực',
      [],
      false,
      6,
    );

    expect(result.motifs[0]).toMatchObject({
      id: 'community',
      name: 'Bộ quy tắc ứng xử để cộng đồng nhỏ tồn tại',
    });
    expect(resources.listMotifs).not.toHaveBeenCalled();
    expect(resources.getMotif).not.toHaveBeenCalled();
    expect(candidates.motifs).toHaveBeenCalledWith(
      'project-id',
      expect.objectContaining({
        taxonomyKeys: ['motif.faction.community'],
        limit: 48,
      }),
    );
    expect(resources.recordEvents).toHaveBeenCalledWith(
      'project-id',
      'RETRIEVED',
      [{ type: 'MOTIF', id: 'community' }],
      expect.objectContaining({
        retrieval: expect.objectContaining({
          candidateCount: 1,
          candidatePoolLimit: 48,
          filterUsed: 'taxonomy',
          fallback: false,
        }),
      }),
    );
  });

  it.each([
    ['chiến tranh thủ thành', 'motif.war', 'WAR'],
    ['khám phá bí cảnh', 'motif.secret-realm', 'SECRET_REALM'],
    ['crafting pháp bảo', 'motif.craft', 'CRAFT'],
    ['thị trường phường thị', 'motif.market', 'MARKET'],
  ])(
    'retrieves %s from its indexed branch',
    async (query, branch, category) => {
      const row = candidate({
        id: branch,
        name: `${category} motif`,
        category,
        taxonomy_key: `${branch}.general`,
        taxonomy_ancestors: ['motif', branch, `${branch}.general`],
        index_terms: query.split(' '),
        facet_keys: [],
      });
      const { service, candidates } = setup({
        motifs: jest
          .fn()
          .mockImplementation((_projectId, filter) =>
            Promise.resolve(filter.taxonomyKeys?.includes(branch) ? [row] : []),
          ),
      });

      const result = await service.search('project-id', query, [], false, 4);

      expect(result.motifs[0]).toMatchObject({ id: branch, category });
      expect(candidates.motifs.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          taxonomyKeys: expect.arrayContaining([branch]),
        }),
      );
    },
  );

  it('preserves compatible/conflicting and repetition-family adjustments after narrowing', async () => {
    const rows = [
      candidate({
        id: 'compatible',
        name: 'Cộng đồng nhỏ giữ chuẩn mực',
        compatible_motifs: ['recent'],
        repetition_family: 'family-b',
      }),
      candidate({
        id: 'diverse',
        name: 'Cộng đồng nhỏ giữ chuẩn mực',
        repetition_family: 'family-b',
      }),
      candidate({
        id: 'same-family',
        name: 'Cộng đồng nhỏ giữ chuẩn mực',
        repetition_family: 'family-a',
      }),
      candidate({
        id: 'conflicting',
        name: 'Cộng đồng nhỏ giữ chuẩn mực',
        conflicting_motifs: ['recent'],
        repetition_family: 'family-b',
      }),
    ];
    const recent = candidate({
      id: 'recent',
      name: 'Previously used motif',
      repetition_family: 'family-a',
    });
    const { service } = setup({
      motifs: jest.fn().mockResolvedValue(rows),
      recent: [recent],
    });

    const result = await service.search(
      'project-id',
      'cộng đồng nhỏ chuẩn mực',
      [],
      false,
      10,
      { recentResourceIds: ['recent'] },
    );

    const ids = result.motifs.map((motif) => motif.id);
    expect(ids.indexOf('compatible')).toBeLessThan(ids.indexOf('diverse'));
    expect(ids.indexOf('diverse')).toBeLessThan(ids.indexOf('same-family'));
    expect(ids.indexOf('same-family')).toBeLessThan(ids.indexOf('conflicting'));
  });

  it('uses a bounded generic DB pool when no indexed hint yields candidates', async () => {
    const fallback = candidate({
      id: 'fallback',
      name: 'Biểu tượng lạ',
      category: 'GENERAL',
      taxonomy_key: 'motif.general',
      taxonomy_ancestors: ['motif', 'motif.general'],
      index_terms: ['biểu', 'tượng', 'lạ'],
      facet_keys: [],
    });
    const motifs = jest.fn().mockImplementation((_projectId, filter) => {
      if (filter.taxonomyKeys?.length) return Promise.resolve([]);
      if (filter.facetKeys?.length) return Promise.resolve([]);
      if (filter.indexTerms?.length) return Promise.resolve([]);
      return Promise.resolve([fallback]);
    });
    const { service, resources } = setup({ motifs });

    const result = await service.search(
      'project-id',
      'một biểu tượng lạ chưa phân loại',
      [],
      false,
      10,
    );

    expect(result.motifs.map((motif) => motif.id)).toEqual(['fallback']);
    expect(resources.listMotifs).not.toHaveBeenCalled();
    expect(motifs.mock.calls.at(-1)?.[1]).toEqual({
      categories: [],
      limit: 80,
    });
    expect(resources.recordEvents).toHaveBeenCalledWith(
      'project-id',
      'RETRIEVED',
      expect.any(Array),
      expect.objectContaining({
        retrieval: expect.objectContaining({
          candidateCount: 1,
          candidatePoolLimit: 80,
          filterUsed: 'generic',
          fallback: true,
        }),
      }),
    );
  });
});
