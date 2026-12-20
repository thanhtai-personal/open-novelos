import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StoryMotifsService } from '@server/root/modules/story-workflow/story-motifs.service';
import {
  ideaRow,
  motifRow,
  skillRow,
  usageRow,
} from '@server/root/modules/story-workflow/story-resources.service.spec-fixtures';

describe('StoryResourcesService.searchSkills', () => {
  it('labels NovelOS and current-project skills in the API result', async () => {
    const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';
    const service = new StoryResourcesService(
      {
        resolve: jest.fn().mockResolvedValue({ id: projectId }),
      } as never,
      {
        searchSkillCatalog: jest.fn().mockResolvedValue([
          skillRow({
            id: 'global-skill',
            project_id: null,
            name: 'novelos-outline-engineering',
            source_ref: '@novelos/skills/outline-engineering/SKILL.md',
          }),
          skillRow({
            id: 'project-skill',
            project_id: projectId,
            name: 'demo-story-outline-engineering',
            description: 'Project outline adapter',
            source_ref: 'skills/outline-engineering/SKILL.md',
          }),
        ]),
        usageForSkillIds: jest.fn().mockResolvedValue([]),
        feedbackForSkillIds: jest.fn().mockResolvedValue([]),
        loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
        recordEvents: jest.fn().mockResolvedValue(undefined),
      } as never,
    );

    const result = await service.searchSkills(
      'demo-story',
      'lấy lại bảng skill xem lấy được chưa',
    );

    expect(result.skills).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'global-skill',
          scope: 'NOVELOS',
          sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
        }),
        expect.objectContaining({
          id: 'project-skill',
          scope: 'PROJECT',
          sourceRef: 'skills/outline-engineering/SKILL.md',
        }),
      ]),
    );
  });
});

describe('StoryResourcesService resource inventory', () => {
  it('deduplicates ideas by canonical ID and returns real paginated usage', async () => {
    const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';
    const service = new StoryResourcesService(
      { resolve: jest.fn().mockResolvedValue({ id: projectId }) } as never,
      {
        pageIdeaCatalog: jest.fn().mockImplementation(
          (
            _projectId: string,
            options: {
              statuses?: string[];
              page?: number;
              pageSize?: number;
            },
          ) => {
            const candidates = [
              {
                ...ideaRow({
                  id: 'canonical-row',
                  source_key: 'IDEA-0007',
                  sync_id: 'sync-canonical',
                  title: 'A canonical idea',
                  metadata_json: {
                    canonicalId: 'IDEA-0007',
                    sourceStatus: 'CANDIDATE',
                    workflowStatus: 'CONSIDERED',
                  },
                }),
                canonical_id: 'IDEA-0007',
                resource_ids: ['canonical-row', 'path-duplicate'],
                aliases: ['path-duplicate'],
              },
              {
                ...ideaRow({
                  id: 'second-row',
                  source_key: 'IDEA-0008',
                  title: 'B second idea',
                  metadata_json: { canonicalId: 'IDEA-0008' },
                }),
                canonical_id: 'IDEA-0008',
                resource_ids: ['second-row'],
                aliases: [],
              },
            ];
            const filtered = options.statuses?.includes('CANDIDATE')
              ? candidates.slice(0, 1)
              : candidates;
            const from = ((options.page ?? 1) - 1) * (options.pageSize ?? 20);
            return Promise.resolve({
              rows: filtered.slice(from, from + (options.pageSize ?? 20)),
              total: filtered.length,
            });
          },
        ),
        usageForIdeaIds: jest.fn().mockResolvedValue([
          usageRow({
            resource_id: 'canonical-row',
            review_outcome: 'APPROVED',
          }),
          usageRow({
            resource_id: 'path-duplicate',
            review_outcome: 'REJECTED',
          }),
        ]),
        feedbackForIdeaIds: jest.fn().mockResolvedValue([]),
        recordEvents: jest.fn().mockResolvedValue(undefined),
      } as never,
    );

    const result = await service.listIdeas('demo-story', {
      page: 1,
      pageSize: 1,
      sortBy: 'title',
      sortOrder: 'asc',
    });

    expect(result.pagination).toEqual({
      page: 1,
      pageSize: 1,
      total: 2,
      totalPages: 2,
      hasNext: true,
    });
    expect(result.ideas).toEqual([
      expect.objectContaining({
        id: 'canonical-row',
        canonicalId: 'IDEA-0007',
        aliases: ['path-duplicate'],
        usageCount: 2,
        approvalCount: 1,
        rejectionCount: 1,
        negativeFeedbackCount: 0,
      }),
    ]);
    expect(result.ideas[0]?.lifecycle).toMatchObject({
      authorStatus: 'CANDIDATE',
      workflowStatus: 'CONSIDERED',
    });

    const usageSorted = await service.listIdeas('demo-story', {
      page: 2,
      pageSize: 1,
      sortBy: 'usageCount',
      sortOrder: 'desc',
    });
    expect(usageSorted.pagination).toMatchObject({
      page: 2,
      pageSize: 1,
      total: 2,
      hasNext: false,
    });
    expect(usageSorted.ideas.map((idea) => idea.id)).toEqual(['second-row']);

    const sourceFiltered = await service.listIdeas('demo-story', {
      statuses: ['CANDIDATE'],
    });
    expect(sourceFiltered.ideas.map((idea) => idea.canonicalId)).toEqual([
      'IDEA-0007',
    ]);
  });
});

describe('StoryResourcesService.prepareToolset', () => {
  it('never loads the opt-in conversation skill through generic writing selection', async () => {
    const service = new StoryResourcesService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-id',
          slug: 'project',
          name: 'Project',
        }),
      } as never,
      { recordEvents: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ styles: [] }) } as never,
    );
    jest.spyOn(service, 'searchSkills').mockResolvedValue({
      skills: [
        {
          id: 'conversation-skill',
          name: 'novelos-vietnamese-author-conversation',
          version: 2,
          sourceRef: '@novelos/skills/vietnamese-author-conversation/SKILL.md',
        },
      ],
    } as never);
    const getSkill = jest.spyOn(service, 'getSkill');

    const result = await service.prepareToolset('project-id', {
      taskType: 'author_conversation',
      query: 'Giải thích thế giới truyện',
    });

    expect(result.recommendedSkills).toEqual([]);
    expect(result.selectedSkillBodies).toEqual([]);
    expect(getSkill).not.toHaveBeenCalled();
  });

  it('loads outline engineering and Vietnamese native prose for Vietnamese outline work with exact provenance', async () => {
    const project = {
      id: 'project-id',
      slug: 'demo-story',
      name: 'Demo Story',
    };
    const structure = {
      id: 'outline-skill-id',
      name: 'novelos-outline-engineering',
      version: 2,
      sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
    };
    const vietnamese = {
      id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
      name: 'novelos-vietnamese-native-prose',
      version: 3,
      sourceRef: '@novelos/skills/vietnamese-native-prose/SKILL.md',
    };
    const style = {
      id: 'project-style-id',
      name: 'TĐCL style',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: true,
      referenceOnly: false,
    };
    const skills = {
      search: jest.fn().mockImplementation((_project: string, query: string) =>
        Promise.resolve({
          skills: query.includes('vietnamese')
            ? [vietnamese]
            : query.includes('outline')
              ? [structure]
              : [],
        }),
      ),
      get: jest.fn().mockImplementation((_project: string, id: string) =>
        Promise.resolve({
          id,
          instructionMd: `skill:${id}`,
        }),
      ),
    };
    const styles = {
      search: jest.fn().mockResolvedValue({ styles: [style] }),
      get: jest.fn().mockResolvedValue({
        ...style,
        instructionMd: 'PROJECT_STYLE_OVERRIDE',
      }),
    };
    const service = new StoryResourcesService(
      { resolve: jest.fn().mockResolvedValue(project) } as never,
      { recordEvents: jest.fn().mockResolvedValue(undefined) } as never,
      skills as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      styles as never,
    );

    const result = await service.prepareToolset('project-id', {
      taskType: 'outline_generation',
      query: 'Viết L2 cho node này',
    });

    expect(result.requiredSkillBodies.map((skill) => skill.id)).toEqual([
      'outline-skill-id',
      '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
    ]);
    expect(result.capabilityComposition?.vietnameseNativeProse).toMatchObject({
      skillId: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
      version: 4,
      mode: 'POLISH',
      styleProfile: 'VI_CLASSICAL_XIANXIA',
    });
    expect(result.projectStyleOverrides).toEqual([
      expect.objectContaining({ instructionMd: 'PROJECT_STYLE_OVERRIDE' }),
    ]);
    expect(result.usedSkillResources).toEqual([
      { id: 'outline-skill-id', version: 2 },
      { id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392', version: 3 },
    ]);
  });

  it('does not auto-apply an unselected project Style Profile', async () => {
    const unselectedStyle = {
      id: 'unselected-style-id',
      name: 'Unselected project style',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: false,
      referenceOnly: false,
    };
    const styles = {
      search: jest
        .fn()
        .mockImplementation(
          (_project: string, _query: string, kinds: string[]) =>
            Promise.resolve({
              styles: kinds.includes('STYLE_PROFILE') ? [unselectedStyle] : [],
            }),
        ),
      get: jest.fn(),
    };
    const service = new StoryResourcesService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-id',
          slug: 'project',
          name: 'Project',
        }),
      } as never,
      { recordEvents: jest.fn().mockResolvedValue(undefined) } as never,
      {
        search: jest.fn().mockResolvedValue({ skills: [] }),
        get: jest.fn(),
      } as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      styles as never,
    );

    const result = await service.prepareToolset('project-id', {
      taskType: 'outline_generation',
      query: 'Write an outline',
      outputLanguage: 'en',
    });

    expect(result.projectStyleOverrides).toEqual([]);
    expect(styles.get).not.toHaveBeenCalled();
    expect(result.warnings).toContain(
      'No project Style Profile is selected. Continue with the author direction and existing manuscript voice; do not auto-apply an unselected or reference profile.',
    );
  });

  it('loads PROJECT outline index and adapters before required GLOBAL craft', async () => {
    const projectIndex = {
      id: 'index-id',
      name: 'demo-story-skill-index',
      version: 1,
      scope: 'PROJECT',
      sourceRef: 'skills/demo-story-skill-index/SKILL.md',
    };
    const projectAdapter = {
      id: 'adapter-id',
      name: 'demo-story-living-outline-generation',
      version: 4,
      scope: 'PROJECT',
      sourceRef: 'skills/demo-story-living-outline-generation/SKILL.md',
    };
    const globalOutline = {
      id: 'global-outline-id',
      name: 'novelos-outline-engineering',
      version: 2,
      scope: 'NOVELOS',
      sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
    };
    const skills = {
      search: jest.fn().mockImplementation((_project: string, query: string) =>
        Promise.resolve({
          skills:
            query === 'outline'
              ? [projectAdapter, globalOutline, projectIndex]
              : query === 'novelos-outline-engineering'
                ? [globalOutline]
                : [],
        }),
      ),
      get: jest.fn().mockImplementation((_project: string, id: string) =>
        Promise.resolve({
          id,
          instructionMd: 'loaded',
        }),
      ),
    };
    const service = new StoryResourcesService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-id',
          slug: 'demo-story',
          name: 'Demo Story',
        }),
      } as never,
      { recordEvents: jest.fn().mockResolvedValue(undefined) } as never,
      skills as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ styles: [] }) } as never,
    );
    const result = await service.prepareToolset('project-id', {
      taskType: 'outline_generation',
      query: 'Xây dàn ý L2 Quỷ Long',
      outputLanguage: 'en',
    });
    expect(result.selectedSkillBodies.map((skill) => skill.id)).toEqual([
      projectIndex.id,
      projectAdapter.id,
      globalOutline.id,
    ]);
    expect(result.requiredSkillBodies.map((skill) => skill.id)).toEqual([
      projectIndex.id,
      projectAdapter.id,
      globalOutline.id,
    ]);
  });

  it('keeps English outline routing structural without loading the Vietnamese prose skill', async () => {
    const skills = {
      search: jest.fn().mockResolvedValue({ skills: [] }),
      get: jest.fn(),
    };
    const service = new StoryResourcesService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-id',
          slug: 'english-project',
          name: 'English',
        }),
      } as never,
      { recordEvents: jest.fn().mockResolvedValue(undefined) } as never,
      skills as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ styles: [] }) } as never,
    );

    const result = await service.prepareToolset('project-id', {
      taskType: 'outline_generation',
      query: 'Generate L2',
      outputLanguage: 'en',
    });

    expect(skills.search).not.toHaveBeenCalledWith(
      'project-id',
      'novelos-vietnamese-native-prose',
      expect.anything(),
      expect.anything(),
    );
    expect(result.capabilityComposition?.vietnameseNativeProse).toBeNull();
    expect(result.capabilityRouting.outlineEngineering.required).toBe(true);
  });

  it('uses explicit chapter and entity context instead of ignoring it', async () => {
    const projectId = '9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f';
    const service = new StoryResourcesService(
      { resolve: jest.fn().mockResolvedValue({ id: projectId }) } as never,
      {
        searchSkillCatalog: jest.fn().mockResolvedValue([]),
        usageForSkillIds: jest.fn().mockResolvedValue([]),
        feedbackForSkillIds: jest.fn().mockResolvedValue([]),
        loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
        searchIdeaCatalog: jest.fn().mockResolvedValue([
          ideaRow({
            id: 'generic',
            source_key: 'IDEA-0001',
            title: 'Arc pressure',
            tags: ['arc'],
          }),
          ideaRow({
            id: 'contextual',
            source_key: 'IDEA-0002',
            title: 'Arc pressure for Lạc Tam Sơn',
            tags: ['arc', 'lac-tam-son', 'chapter-12'],
            characters: ['lac-tam-son'],
          }),
        ]),
        usageForIdeaIds: jest.fn().mockResolvedValue([]),
        feedbackForIdeaIds: jest.fn().mockResolvedValue([]),
        listStyles: jest.fn().mockResolvedValue([]),
        listUsage: jest.fn().mockResolvedValue([]),
        listFeedback: jest.fn().mockResolvedValue([]),
        recordEvents: jest.fn().mockResolvedValue(undefined),
      } as never,
      { search: jest.fn().mockResolvedValue({ skills: [] }) } as never,
      undefined,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ styles: [] }) } as never,
    );

    const result = await service.prepareToolset('demo-story', {
      taskType: 'ARC_OUTLINE',
      query: 'arc pressure',
      chapterId: 'chapter-12',
      entityIds: ['lac-tam-son'],
    });

    expect(result.recommendedIdeas[0].id).toBe('contextual');
    expect(result.rankingContextApplied).toEqual({
      chapterId: 'chapter-12',
      referenceCount: 1,
      recentResourceCount: 0,
      ideaScopes: ['GENERAL', 'MOTIF'],
    });
  });

  it('uses curated motif compatibility and conflict signals', async () => {
    const projects = {
      resolve: jest
        .fn()
        .mockResolvedValue({ id: 'project', owner_user_id: null }),
    };
    const rows = [
      motifRow({
        id: 'compatible',
        source_key: 'MOTIF-001',
        compatible_motifs: ['recent-motif'],
        taxonomy_key: 'motif.generic',
        taxonomy_ancestors: ['motif', 'motif.generic'],
        index_terms: ['giấu', 'giá', 'phải', 'trả'],
        facet_keys: [],
      }),
      motifRow({
        id: 'conflicting',
        source_key: 'MOTIF-002',
        conflicting_motifs: ['recent-motif'],
        taxonomy_key: 'motif.generic',
        taxonomy_ancestors: ['motif', 'motif.generic'],
        index_terms: ['giấu', 'giá', 'phải', 'trả'],
        facet_keys: [],
      }),
    ];
    const resources = { recordEvents: jest.fn().mockResolvedValue(undefined) };
    const motifs = new StoryMotifsService(
      projects as never,
      resources as never,
      {
        motifs: jest.fn().mockResolvedValue(rows),
        motifsByReferences: jest.fn().mockResolvedValue([]),
        usageForResources: jest.fn().mockResolvedValue([]),
        feedbackForResources: jest.fn().mockResolvedValue([]),
      } as never,
    );
    const service = new StoryResourcesService(
      projects as never,
      resources as never,
      {} as never,
      {} as never,
      motifs,
    );

    const result = await service.searchMotifs(
      'demo-story',
      'giấu giá phải trả',
      [],
      false,
      10,
      { recentResourceIds: ['recent-motif'] },
    );

    expect(result.motifs.map((motif) => motif.id)).toEqual([
      'compatible',
      'conflicting',
    ]);
  });

  it('loads independent style and scene-description resources for prose toolsets', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-id' }),
    };
    const resources = { recordEvents: jest.fn().mockResolvedValue(undefined) };
    const craft = {
      id: 'craft-id',
      name: 'scene-craft',
      category: 'SCENE_WRITING',
      version: 1,
    };
    const style = {
      id: 'style-id',
      name: 'house-style',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: true,
    };
    const scenery = {
      id: 'scenery-id',
      name: 'mountain scenery',
      resourceKind: 'SCENE_DESCRIPTION',
      scope: 'PROJECT',
      activeForProject: true,
    };
    const skills = {
      search: jest.fn().mockResolvedValue({ skills: [craft] }),
      get: jest.fn().mockImplementation((_project: string, id: string) =>
        Promise.resolve({
          id,
          instructionMd: `body:${id}`,
        }),
      ),
    };
    const styles = {
      search: jest
        .fn()
        .mockImplementation(
          (_project: string, _query: string, kinds: string[]) =>
            Promise.resolve({
              styles: kinds.includes('STYLE_PROFILE') ? [style] : [scenery],
            }),
        ),
      get: jest.fn().mockImplementation((_project: string, id: string) =>
        Promise.resolve({
          id,
          instructionMd: `body:${id}`,
        }),
      ),
    };
    const service = new StoryResourcesService(
      projects as never,
      resources as never,
      skills as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      styles as never,
    );

    const result = await service.prepareToolset('project-id', {
      taskType: 'write_chapter',
      query: 'duel at the mountain gate',
    });

    expect(result.recommendedStyles).toEqual([style]);
    expect(result.recommendedSceneResources).toEqual([scenery]);
    expect(result.recommendedSkills.map((item) => item.id)).toEqual([
      'craft-id',
    ]);
    expect(result.selectedSkillBodies.map((item) => item.id)).toEqual([
      'craft-id',
    ]);
    expect(result.selectedStyleBodies.map((item) => item.id)).toEqual([
      'style-id',
      'scenery-id',
    ]);
    expect(resources.recordEvents).toHaveBeenCalledWith(
      'project-id',
      'RECOMMENDED',
      expect.arrayContaining([
        expect.objectContaining({ type: 'STYLE', id: 'style-id' }),
        expect.objectContaining({ type: 'STYLE', id: 'scenery-id' }),
      ]),
      expect.objectContaining({ taskType: 'write_chapter' }),
    );
  });

  it('keeps reference-only style studies out of automatic prose voice and scene loadouts', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-id' }),
    };
    const resources = { recordEvents: jest.fn().mockResolvedValue(undefined) };
    const profile = {
      id: 'approved-profile',
      name: 'approved house voice',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: true,
      referenceOnly: false,
    };
    const reference = {
      id: 'reference-study',
      name: 'reference novel style',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: true,
      referenceOnly: true,
    };
    const excluded = {
      id: 'excluded-study',
      name: 'draft profile',
      resourceKind: 'STYLE_PROFILE',
      scope: 'PROJECT',
      activeForProject: true,
      referenceOnly: false,
      avoidContexts: ['AUTOMATIC_APPLICATION'],
    };
    const pack = {
      id: 'scene-pack',
      name: 'scene description',
      resourceKind: 'SCENE_DESCRIPTION',
      scope: 'PROJECT',
      activeForProject: true,
      referenceOnly: false,
    };
    const styles = {
      search: jest
        .fn()
        .mockImplementation(
          (_project: string, _query: string, kinds: string[]) =>
            Promise.resolve({
              styles: kinds.includes('STYLE_PROFILE')
                ? [reference, excluded, profile]
                : [
                    { ...pack, id: 'reference-scene', referenceOnly: true },
                    pack,
                  ],
            }),
        ),
      get: jest.fn().mockImplementation((_project: string, id: string) =>
        Promise.resolve({
          id,
          instructionMd: `body:${id}`,
          resourceKind:
            id === 'approved-profile' ? 'STYLE_PROFILE' : 'SCENE_DESCRIPTION',
          scope: 'PROJECT',
        }),
      ),
    };
    const service = new StoryResourcesService(
      projects as never,
      resources as never,
      { search: jest.fn().mockResolvedValue({ skills: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ ideas: [] }) } as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      styles as never,
    );

    const result = await service.prepareToolset('project-id', {
      taskType: 'write_chapter',
      query: 'a scene at the mountain gate',
    });

    expect(result.recommendedStyles.map((style) => style.id)).toEqual([
      'approved-profile',
    ]);
    expect(result.recommendedSceneResources.map((style) => style.id)).toEqual([
      'scene-pack',
    ]);
    expect(result.selectedStyleBodies.map((style) => style.id)).toEqual([
      'approved-profile',
      'scene-pack',
    ]);
    expect(result.projectStyleOverrides.map((style) => style.id)).toEqual([
      'approved-profile',
    ]);
    expect(styles.get).toHaveBeenCalledTimes(2);
  });

  it('routes idea scopes by creation stage without mixing world initialization into scene prose', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-id' }),
    };
    const resources = { recordEvents: jest.fn().mockResolvedValue(undefined) };
    const ideas = { search: jest.fn().mockResolvedValue({ ideas: [] }) };
    const service = new StoryResourcesService(
      projects as never,
      resources as never,
      { search: jest.fn().mockResolvedValue({ skills: [] }) } as never,
      ideas as never,
      { search: jest.fn().mockResolvedValue({ motifs: [] }) } as never,
      {
        search: jest.fn().mockResolvedValue({ styles: [] }),
        get: jest.fn(),
      } as never,
    );

    await service.prepareToolset('project-id', {
      taskType: 'write_scene',
      query: 'a tense arrival',
    });

    expect(ideas.search).toHaveBeenCalledWith(
      'project-id',
      'a tense arrival',
      [],
      ['ACTIVE', 'CONSIDERED'],
      6,
      expect.any(Object),
      ['GENERAL', 'SCENE'],
    );
  });
});

describe('StoryResourcesService usage attachment', () => {
  it('records independent styles, legacy STYLE skills, and motifs with their own resource types', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-id' }),
    };
    const resources = {
      getSkill: jest.fn().mockResolvedValue({
        id: 'style-id',
        version: 2,
        domain: 'STORY',
        category: 'STYLE',
      }),
      getMotif: jest.fn().mockResolvedValue({ id: 'motif-id' }),
      getStyle: jest.fn().mockResolvedValue({ id: 'style-resource-id' }),
      addUsage: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryResourcesService(
      projects as never,
      resources as never,
    );

    await service.attachValidatedUsage(
      'project-id',
      'DOCUMENT_VERSION',
      'chapter-version-id',
      {
        skills: [{ id: 'style-id', version: 2 }],
        motifs: [{ id: 'motif-id', usage: 'variation-a' }],
        styles: [{ id: 'style-resource-id' }],
      },
    );

    expect(resources.addUsage).toHaveBeenCalledWith(
      'project-id',
      'DOCUMENT_VERSION',
      'chapter-version-id',
      [
        { type: 'SKILL', id: 'style-id', version: 2 },
        {
          type: 'MOTIF',
          id: 'motif-id',
          usage: { id: 'motif-id', usage: 'variation-a' },
        },
        { type: 'STYLE', id: 'style-resource-id' },
      ],
    );
  });
});
