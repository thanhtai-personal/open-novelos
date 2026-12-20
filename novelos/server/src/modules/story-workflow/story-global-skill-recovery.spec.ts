import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { builtInGlobalChapterSkill } from '@server/root/modules/story-workflow/builtin-chapter-skill-catalog';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StorySkillRoutingService } from '@server/root/modules/story-workflow/story-skill-routing.service';
import { StorySkillsService } from '@server/root/modules/story-workflow/story-skills.service';
import { skillRow } from '@server/root/modules/story-workflow/story-resources.service.spec-fixtures';

const SLUGS = [
  'novelos-scene-beat-planning',
  'description-atmosphere',
  'novelos-fiction-critic',
  'novelos-writing-evaluation-memory',
];

function storeWithExisting(
  existing: unknown[] = [],
  insertError: unknown = null,
) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'is', 'eq']) {
    query[method] = jest.fn(() => query);
  }
  query.limit = jest.fn(() => Promise.resolve({ data: existing, error: null }));
  query.insert = jest.fn(() => Promise.resolve({ error: insertError }));
  const from = jest.fn(() => query);
  const createServiceRoleClient = jest.fn(() => ({ from }));
  return {
    store: new StoryResourcesDataAccess({ createServiceRoleClient } as never),
    query,
    from,
    createServiceRoleClient,
  };
}

describe('GLOBAL chapter skill recovery via the ordinary NovelOS API connection', () => {
  it.each(SLUGS)(
    'packages exact checked-in source and index for %s',
    (slug) => {
      const source = builtInGlobalChapterSkill(slug);
      expect(source).not.toBeNull();
      const directory = slug.replace(/^novelos-/u, '');
      const root = resolve(__dirname, '../../../../skills', directory);
      const markdown = readFileSync(resolve(root, 'SKILL.md'), 'utf8');
      const indexRaw = readFileSync(resolve(root, 'skill.index.json'), 'utf8');
      const hash = createHash('sha256')
        .update(`${markdown}\n--- skill.index.json ---\n${indexRaw}`)
        .digest('hex');
      expect(source).toMatchObject({
        slug,
        name: slug,
        status: 'ACTIVE',
        version: JSON.parse(indexRaw).version,
        domain: 'STORY',
        source_ref: `@novelos/skills/${directory}/SKILL.md`,
        source_hash: hash,
        instruction_md: expect.stringContaining('#'),
      });
      expect(source?.retrieval_json).toEqual(JSON.parse(indexRaw));
    },
  );

  it('refuses any unbundled GLOBAL name without even connecting to the database', async () => {
    const { store, createServiceRoleClient } = storeWithExisting();
    expect(
      await store.restoreMissingBuiltInGlobalChapterSkill(
        'novelos-outline-engineering',
      ),
    ).toBe(false);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('creates only a missing GLOBAL entry with SYNC provenance and no project ownership', async () => {
    const { store, query } = storeWithExisting();
    expect(await store.restoreMissingBuiltInGlobalChapterSkill(SLUGS[0])).toBe(
      true,
    );
    expect(query.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: SLUGS[0],
        status: 'ACTIVE',
        category: 'CHAPTER_OUTLINE',
        created_by_type: 'SYNC',
        owner_user_id: null,
        project_id: null,
        source_hash: expect.any(String),
      }),
    );
  });

  it('does not reactivate or overwrite a deliberately archived/deprecated GLOBAL row', async () => {
    const { store, query } = storeWithExisting([
      { id: 'original', status: 'DEPRECATED' },
    ]);
    expect(await store.restoreMissingBuiltInGlobalChapterSkill(SLUGS[1])).toBe(
      false,
    );
    expect(query.insert).not.toHaveBeenCalled();
  });

  it('treats concurrent unique-key insertion as a safe no-op', async () => {
    const { store } = storeWithExisting([], {
      code: '23505',
      message: 'duplicate',
    });
    expect(await store.restoreMissingBuiltInGlobalChapterSkill(SLUGS[2])).toBe(
      false,
    );
  });
});

describe('MCP chapter routing with missing GLOBAL craft sources', () => {
  const canonical = (slug: string, num: string, directory: string) => ({
    id: num,
    name: slug,
    status: 'ACTIVE',
    version: 1,
    resource_scope: 'GLOBAL',
    source_ref: `@novelos/skills/${directory}/SKILL.md`,
  });
  const chapter = [
    canonical(
      'novelos-scene-beat-planning',
      'd0ad992f-0699-5ca5-8576-82b777d32583',
      'scene-beat-planning',
    ),
    canonical(
      'novelos-novel-writing',
      'fcd857e9-5097-5b89-802e-e23bac131e63',
      'novel-writing',
    ),
    canonical(
      'description-atmosphere',
      'ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9',
      'description-atmosphere',
    ),
    canonical(
      'novelos-fiction-critic',
      '5f27eb67-8962-52ea-91cf-b424f556ed7e',
      'fiction-critic',
    ),
    canonical(
      'novelos-prose-editing-rewrite',
      '4a032d53-89a4-5368-bd6d-612be2340290',
      'prose-editing-rewrite',
    ),
    canonical(
      'novelos-writing-evaluation-memory',
      'e7c71278-af15-56f5-be62-a5756e84bd0d',
      'writing-evaluation-memory',
    ),
  ];
  const req = (service: StorySkillRoutingService) =>
    service.attachOperationRouting({
      projectId: 'project',
      ownerUserId: 'author',
      operation: 'createChapterDraft',
      payload: {},
      response: { ok: true },
    });

  it('recovers missing chapter GLOBAL craft sources then routes real catalog IDs', async () => {
    const resources = {
      listSkillCatalog: jest
        .fn()
        .mockResolvedValueOnce(
          chapter.filter((row) => !SLUGS.includes(row.name)),
        )
        .mockResolvedValueOnce(chapter),
      restoreMissingBuiltInGlobalChapterSkill: jest
        .fn()
        .mockResolvedValue(true),
    };
    const result = await req(new StorySkillRoutingService(resources as never));
    expect(
      resources.restoreMissingBuiltInGlobalChapterSkill.mock.calls.map(
        (call) => call[0],
      ),
    ).toEqual(SLUGS);
    expect(result).toMatchObject({
      skillRouting: chapter.map((row) => ({ skillId: row.id, version: 1 })),
    });
    expect(resources.listSkillCatalog).toHaveBeenCalledTimes(2);
  });

  it('does not reactivate a known inactive row', async () => {
    const resources = {
      listSkillCatalog: jest
        .fn()
        .mockResolvedValue([
          ...chapter.filter((row) => row.name !== SLUGS[0]),
          { ...chapter[0], status: 'ARCHIVED' },
        ]),
      restoreMissingBuiltInGlobalChapterSkill: jest.fn(),
    };
    await expect(
      req(new StorySkillRoutingService(resources as never)),
    ).resolves.toMatchObject({
      warnings: [
        expect.objectContaining({
          code: 'SKILL_NOT_FOUND',
          details: expect.objectContaining({ reason: 'GLOBAL_SKILL_INACTIVE' }),
        }),
      ],
    });
    expect(
      resources.restoreMissingBuiltInGlobalChapterSkill,
    ).not.toHaveBeenCalled();
  });

  it('supports exact MCP search recovery without full catalog scans', async () => {
    const resources = {
      restoreMissingBuiltInGlobalChapterSkill: jest
        .fn()
        .mockResolvedValue(true),
      searchSkillCatalog: jest.fn().mockResolvedValue([
        skillRow({
          id: 'restored',
          slug: SLUGS[1],
          name: SLUGS[1],
          status: 'ACTIVE',
          resource_scope: 'GLOBAL',
        }),
      ]),
      usageForSkillIds: jest.fn().mockResolvedValue([]),
      feedbackForSkillIds: jest.fn().mockResolvedValue([]),
      loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
      recordEvents: jest.fn().mockResolvedValue(undefined),
      listSkillCatalog: jest.fn(() => {
        throw new Error('Full scan not allowed');
      }),
    };
    const service = new StorySkillsService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project', owner_user_id: 'author' }),
      } as never,
      resources as never,
    );
    const result = await service.search('project', SLUGS[1]);
    expect(result.searchStatus).toBe('MATCHED');
    expect(result.skills[0].name).toBe(SLUGS[1]);
    expect(
      resources.restoreMissingBuiltInGlobalChapterSkill,
    ).toHaveBeenCalledWith(SLUGS[1]);
    expect(resources.listSkillCatalog).not.toHaveBeenCalled();
  });
});
