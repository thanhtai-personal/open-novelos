import { Injectable } from '@nestjs/common';
import { PrepareWritingToolsetDto } from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StoryIdeasService } from '@server/root/modules/story-workflow/story-ideas.service';
import { StoryMotifsService } from '@server/root/modules/story-workflow/story-motifs.service';
import {
  asArray,
  RankingContext,
  resourceId,
  StoryResourceListOptions,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import { StorySkillsService } from '@server/root/modules/story-workflow/story-skills.service';
import { StoryStylesService } from '@server/root/modules/story-workflow/story-styles.service';
import {
  isOutlineRelatedTask,
  resolveOutlineLanguageRouting,
} from '@server/root/modules/story-workflow/outline-language-routing.policy';
import { resolveAuthorConversation } from '@server/root/modules/story-workflow/author-conversation.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { isGptPluginOnlySkillName } from '@server/root/modules/story-workflow/skill-surface.policy';
import {
  executeOutlineEngineeringChecks,
  planOutlineSkillProvenance,
  type NodeSkillDeclaration,
  type NodeSkillProvenance,
} from '@server/root/modules/story-workflow/story-skill-provenance.policy';

@Injectable()
export class StoryResourcesService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resources: StoryResourcesDataAccess,
    private readonly skills: StorySkillsService = new StorySkillsService(
      projects,
      resources,
    ),
    private readonly ideas: StoryIdeasService = new StoryIdeasService(
      projects,
      resources,
    ),
    private readonly motifs: StoryMotifsService = new StoryMotifsService(
      projects,
      resources,
    ),
    private readonly styles: StoryStylesService = new StoryStylesService(
      projects,
      resources,
    ),
  ) {}

  searchSkills(
    projectRef: string,
    query: string,
    categories: string[] = [],
    limit = 8,
  ) {
    return this.skills.search(projectRef, query, categories, limit);
  }

  listSkills(projectRef: string, options: StoryResourceListOptions = {}) {
    return this.skills.list(projectRef, options);
  }

  getSkill(
    projectRef: string,
    skillId: string,
    referencePath?: string,
    purpose?: 'CREATIVE' | 'ADMIN',
  ) {
    return this.skills.get(projectRef, skillId, referencePath, purpose);
  }

  async planOutlineNodeSkillProvenance(input: {
    projectId: string;
    ownerUserId: string | null;
    unitIds: string[];
    declarations?: NodeSkillDeclaration[];
    readSession?: {
      userId?: string;
      oauthClientId: string;
      chatSessionHash: string;
    };
    runId: string;
    validationContext?: {
      documentType: string;
      resolutionLevel: number;
      units: Record<string, unknown>[];
    };
  }): Promise<NodeSkillProvenance[]> {
    if (!input.declarations?.length) return [];
    const skillIds = [...new Set(input.declarations.map((row) => row.skillId))];
    const [skills, reads] = await Promise.all([
      Promise.all(
        skillIds.map((id) =>
          this.resources.getSkill(input.projectId, id, input.ownerUserId),
        ),
      ),
      input.readSession?.userId
        ? this.resources.listRecentSkillReads({
            projectId: input.projectId,
            userId: input.readSession.userId,
            oauthClientId: input.readSession.oauthClientId,
            chatSessionHash: input.readSession.chatSessionHash,
          })
        : Promise.resolve([]),
    ]);
    const catalog = skills
      .filter((row) => row?.domain === 'STORY')
      .map((row) => ({
        id: row!.id,
        name: row!.name,
        version: row!.version,
        resource_scope: row!.resource_scope,
      }));
    const rows = planOutlineSkillProvenance({
      unitIds: input.unitIds,
      declarations: input.declarations,
      skills: catalog,
      reads,
      ...(input.readSession?.userId
        ? {
            readScope: {
              projectId: input.projectId,
              userId: input.readSession.userId,
              oauthClientId: input.readSession.oauthClientId,
              chatSessionHash: input.readSession.chatSessionHash,
            },
          }
        : {}),
      runId: input.runId,
    });
    if (input.validationContext)
      rows.push(
        ...executeOutlineEngineeringChecks({
          declarations: input.declarations,
          skills: catalog,
          runId: input.runId,
          ...input.validationContext,
        }),
      );
    return rows;
  }

  addOutlineNodeSkillProvenance(
    projectId: string,
    versionId: string,
    rows: NodeSkillProvenance[],
  ) {
    return this.resources.addNodeSkillProvenance(projectId, versionId, rows);
  }

  searchIdeas(
    projectRef: string,
    query: string,
    tags: string[] = [],
    statuses: string[] = ['ACTIVE', 'CONSIDERED'],
    limit = 10,
    context?: RankingContext,
    scopes: Array<'GENERAL' | 'WORLD_INITIAL' | 'MOTIF' | 'SCENE'> = [],
  ) {
    return this.ideas.search(
      projectRef,
      query,
      tags,
      statuses,
      limit,
      context,
      scopes,
    );
  }

  listIdeas(projectRef: string, options: StoryResourceListOptions = {}) {
    return this.ideas.list(projectRef, options);
  }

  getIdea(
    projectRef: string,
    ideaId: string,
    options: {
      contentOffset?: number;
      maxChars?: number;
      expectedRevision?: string;
    } = {},
  ) {
    return this.ideas.get(projectRef, ideaId, options);
  }

  searchMotifs(
    projectRef: string,
    query: string,
    categories: string[] = [],
    excludeRecentlyUsed = true,
    limit = 10,
    context?: RankingContext,
  ) {
    return this.motifs.search(
      projectRef,
      query,
      categories,
      excludeRecentlyUsed,
      limit,
      context,
    );
  }

  listMotifs(projectRef: string, options: StoryResourceListOptions = {}) {
    return this.motifs.list(projectRef, options);
  }

  getMotif(
    projectRef: string,
    motifId: string,
    options: {
      contentOffset?: number;
      maxChars?: number;
      expectedRevision?: string;
    } = {},
  ) {
    return this.motifs.get(projectRef, motifId, options);
  }

  searchStyles(
    projectRef: string,
    query: string,
    kinds: Array<'STYLE_PROFILE' | 'SCENE_DESCRIPTION'> = [],
    limit = 6,
    context?: RankingContext,
  ) {
    return this.styles.search(projectRef, query, kinds, limit, context);
  }

  listStyles(projectRef: string, options: StoryResourceListOptions = {}) {
    return this.styles.list(projectRef, options);
  }

  getStyle(projectRef: string, styleId: string) {
    return this.styles.get(projectRef, styleId);
  }

  listProjectStyles(
    projectRef: string,
    options: StoryResourceListOptions = {},
  ) {
    return this.styles.list(projectRef, {
      ...options,
      categories: ['STYLE_PROFILE'],
    });
  }

  proposeProjectStyleUpdate(
    projectRef: string,
    styleId: string,
    authorId: string,
    proposal: {
      name: string;
      summary: string;
      instructionMd: string;
      tags: string[];
    },
  ) {
    return this.styles.proposeProjectStyleUpdate(
      projectRef,
      styleId,
      authorId,
      proposal,
    );
  }

  selectProjectStyle(projectRef: string, styleId: string) {
    return this.styles.selectProjectStyle(projectRef, styleId);
  }

  async prepareToolset(projectRef: string, input: PrepareWritingToolsetDto) {
    const categoryHints = this.categoriesForTask(input.taskType);
    const proseStyle = this.requiresStyle(input.taskType);
    const outlineTask = isOutlineRelatedTask(input);
    const baseCategories = categoryHints.filter(
      (category) => category !== 'STYLE',
    );
    const project = await this.projects.resolve(projectRef);
    const capabilityComposition = resolveOutlineLanguageRouting({
      taskType: input.taskType,
      query: input.query,
      outputLanguage: input.outputLanguage,
      projectSlug: project.slug,
      projectName: project.name,
      projectStyleProfile: input.projectStyleProfile,
      targetDocumentType: input.targetDocumentType,
    });
    const vietnameseOutline =
      capabilityComposition?.vietnameseNativeProse ?? null;
    const ideaScopes = this.ideaScopesForTask(input.taskType);
    // Keep the fallback typed the same as live skill search (which now includes
    // diagnostic metadata); otherwise Promise.all infers never[] for .find().
    const emptySkillSearch: Awaited<ReturnType<StorySkillsService['search']>> =
      {
        skills: [],
        searchStatus: 'NO_MATCHES',
        searchGuidance: undefined,
      };
    const [
      skills,
      outlineEngineering,
      vietnameseProse,
      projectOutline,
      styles,
      sceneResources,
      ideas,
      motifs,
    ] = await Promise.all([
      this.searchSkills(projectRef, input.query, baseCategories, 4),
      outlineTask
        ? this.searchSkills(projectRef, 'novelos-outline-engineering', [], 8)
        : Promise.resolve(emptySkillSearch),
      vietnameseOutline
        ? this.searchSkills(
            projectRef,
            'novelos-vietnamese-native-prose',
            ['STYLE'],
            8,
          )
        : Promise.resolve(emptySkillSearch),
      outlineTask
        ? this.searchSkills(projectRef, 'outline', [], 20)
        : Promise.resolve(emptySkillSearch),
      proseStyle || outlineTask
        ? this.searchStyles(
            projectRef,
            input.query,
            ['STYLE_PROFILE'],
            24,
            input,
          )
        : Promise.resolve({ styles: [] }),
      proseStyle
        ? this.searchStyles(
            projectRef,
            input.query,
            ['SCENE_DESCRIPTION'],
            3,
            input,
          )
        : Promise.resolve({ styles: [] }),
      this.searchIdeas(
        projectRef,
        input.query,
        [],
        ['ACTIVE', 'CONSIDERED'],
        6,
        input,
        ideaScopes,
      ),
      this.searchMotifs(projectRef, input.query, [], true, 6, input),
    ]);
    const routedStructureSkill = outlineEngineering.skills.find(
      (skill) =>
        skill.name === 'novelos-outline-engineering' ||
        skill.sourceRef
          ?.replace(/\\/gu, '/')
          .endsWith('/outline-engineering/SKILL.md'),
    );
    const routedVietnameseSkill = vietnameseOutline
      ? vietnameseProse.skills.find(
          (skill) =>
            skill.id === vietnameseOutline.skillId ||
            skill.name === vietnameseOutline.skillName ||
            skill.sourceRef
              ?.replace(/\\/gu, '/')
              .endsWith('/vietnamese-native-prose/SKILL.md'),
        )
      : undefined;
    const projectOutlineSkills = projectOutline.skills
      .filter((skill) => skill.scope === 'PROJECT')
      .sort(
        (left, right) =>
          Number(right.name.endsWith('-skill-index')) -
            Number(left.name.endsWith('-skill-index')) ||
          left.name.localeCompare(right.name),
      );
    const selectedSkills = projectOutlineSkills
      .concat(skills.skills)
      .concat(routedStructureSkill ? [routedStructureSkill] : [])
      .concat(routedVietnameseSkill ? [routedVietnameseSkill] : [])
      // GPT-only adapters are not GLOBAL craft skills. Exclude before any body read.
      .filter((skill) => !isGptPluginOnlySkillName(skill.name))
      .filter(
        (skill, index, rows) =>
          rows.findIndex((candidate) => candidate.id === skill.id) === index,
      )
      .sort((left, right) => {
        const required = (skill: (typeof skills.skills)[number]) =>
          skill.id === routedStructureSkill?.id ||
          skill.id === routedVietnameseSkill?.id;
        const project = (skill: (typeof skills.skills)[number]) =>
          projectOutlineSkills.some((candidate) => candidate.id === skill.id);
        return (
          Number(project(right)) - Number(project(left)) ||
          Number(required(right)) - Number(required(left))
        );
      })
      .slice(0, Math.max(4, projectOutlineSkills.length + 2));
    const requiredSkillIds = new Set(
      [
        ...projectOutlineSkills.map((skill) => skill.id),
        routedStructureSkill?.id,
        routedVietnameseSkill?.id,
      ].filter((id): id is string => Boolean(id)),
    );
    const selectedSkillBodies = await Promise.all(
      selectedSkills.map((skill) => this.getSkill(projectRef, skill.id)),
    );
    // Recommendation searches may include reference-only study profiles.
    // They remain available to explicit author searches, but never become
    // the automatic project voice or scene-description loadout.
    const selectedProjectProfile = styles.styles.find(
      (style) =>
        style.scope === 'PROJECT' &&
        style.activeForProject === true &&
        !style.referenceOnly &&
        !style.avoidContexts?.includes('AUTOMATIC_APPLICATION'),
    );
    const availableProfiles = styles.styles.filter(
      (style) =>
        !style.referenceOnly &&
        !style.avoidContexts?.includes('AUTOMATIC_APPLICATION'),
    );
    const eligibleSceneResources = sceneResources.styles.filter(
      (style) =>
        !style.referenceOnly &&
        !style.avoidContexts?.includes('AUTOMATIC_APPLICATION'),
    );
    // Only the explicitly selected project profile may enter the automatic
    // writing context. Available but unselected profiles stay discoverable in
    // recommendations and must be chosen by the author before application.
    const selectedStyles = [
      ...(selectedProjectProfile ? [selectedProjectProfile] : []),
      ...eligibleSceneResources.slice(0, 3),
    ];
    const selectedStyleBodies = await Promise.all(
      selectedStyles.map((style) => this.getStyle(projectRef, style.id)),
    );
    const requiredSkillBodies = selectedSkillBodies.filter((skill) =>
      requiredSkillIds.has(skill.id),
    );
    const projectStyleOverrides = selectedStyleBodies.filter(
      (style) =>
        style.resourceKind === 'STYLE_PROFILE' && style.scope === 'PROJECT',
    );
    await this.resources.recordEvents(
      project.id,
      'RECOMMENDED',
      [
        ...selectedSkills.map((skill) => ({
          type: 'SKILL' as const,
          id: skill.id,
          version: skill.version,
        })),
        ...ideas.ideas.map((idea) => ({
          type: 'IDEA' as const,
          id: idea.id,
        })),
        ...motifs.motifs.map((motif) => ({
          type: 'MOTIF' as const,
          id: motif.id,
        })),
        ...selectedStyles.map((style) => ({
          type: 'STYLE' as const,
          id: style.id,
        })),
      ],
      { taskType: input.taskType, query: input.query },
    );
    return {
      recommendedSkills: selectedSkills,
      recommendedStyles: availableProfiles.slice(0, 2),
      recommendedSceneResources: eligibleSceneResources,
      selectedSkillBodies,
      requiredSkillBodies,
      projectStyleOverrides,
      authorConversation: resolveAuthorConversation({
        latestAuthorMessage: input.query,
        conversationLanguage: input.conversationLanguage,
        authorLanguage: input.authorLanguage,
        projectDefaultLanguage: input.projectDefaultLanguage,
      }),
      capabilityComposition,
      capabilityRouting: {
        outlineEngineering: {
          required: outlineTask,
          loaded: Boolean(routedStructureSkill),
          skillId: routedStructureSkill?.id ?? null,
          version: routedStructureSkill?.version ?? null,
          sourceRef:
            routedStructureSkill?.sourceRef ??
            '@novelos/skills/outline-engineering/SKILL.md',
        },
        vietnameseNativeProse: vietnameseOutline
          ? {
              required: true,
              loaded: Boolean(routedVietnameseSkill),
              skillId: routedVietnameseSkill?.id ?? vietnameseOutline.skillId,
              version:
                routedVietnameseSkill?.version ?? vietnameseOutline.version,
              mode: vietnameseOutline.mode,
              styleProfile: vietnameseOutline.styleProfile,
              independentWorkflowStage: false,
            }
          : null,
      },
      usedSkillResources: selectedSkills
        .filter((skill) => requiredSkillIds.has(skill.id))
        .map((skill) => ({ id: skill.id, version: skill.version })),
      selectedStyleBodies,
      recommendedIdeas: ideas.ideas,
      recommendedMotifs: motifs.motifs,
      rankingContextApplied: {
        chapterId: input.chapterId ?? null,
        referenceCount:
          (input.arcIds?.length ?? 0) +
          (input.entityIds?.length ?? 0) +
          (input.threadIds?.length ?? 0) +
          (input.capabilityIds?.length ?? 0),
        recentResourceCount: input.recentResourceIds?.length ?? 0,
        ideaScopes,
      },
      resourcePolicy: {
        styles:
          proseStyle || outlineTask
            ? selectedProjectProfile
              ? 'USE_EXPLICITLY_SELECTED_PROJECT_STYLE_PROFILE'
              : 'NO_SELECTED_PROJECT_STYLE_PROFILE_USE_AUTHOR_DIRECTION'
            : 'NOT_REQUIRED_FOR_THIS_TASK',
        sceneResources: proseStyle
          ? 'LOAD_ONLY_CONTEXT_RELEVANT_DESCRIPTION_RESOURCES'
          : 'NOT_REQUIRED_FOR_THIS_TASK',
        ideas: 'NON_CANON_MATERIAL',
        motifs: 'OPTIONAL_CRAFT_MATERIAL_RECORD_WHEN_USED',
        rule: 'Resolve current canon/owner sources first. For substantial outline expansion, actively inspect the returned ideas and motifs before inventing from scratch; also search relevant project character/social/world resources when the outline needs more lived-in lines. Style and scene-description resources control expression only. Ideas remain non-canon and are routed by creative scope. Record only resources actually used; never force an unrelated motif or description pack.',
      },
      warnings: [
        ...((proseStyle || outlineTask) && !selectedProjectProfile
          ? [
              'No project Style Profile is selected. Continue with the author direction and existing manuscript voice; do not auto-apply an unselected or reference profile.',
            ]
          : []),
        ...(outlineTask && !routedStructureSkill
          ? [
              'NovelOS outline engineering skill was not available in the active skill catalog; the workflow still requires structure-first outline behavior.',
            ]
          : []),
        ...(vietnameseOutline && !routedVietnameseSkill
          ? [
              `Required skill ${vietnameseOutline.skillName} v${vietnameseOutline.version} was not available in the active skill catalog.`,
            ]
          : []),
        ...(motifs.motifs.length
          ? []
          : [
              'No relevant fresh motif candidate was found. Continue without a motif rather than forcing an unrelated one.',
            ]),
        ...motifs.motifs
          .filter((motif) => motif.overuseRisk === 'HIGH')
          .map((motif) => `Motif ${motif.name} has HIGH overuse risk.`),
      ],
    };
  }

  async attachValidatedUsage(
    projectRef: string,
    artifactType: 'DOCUMENT_VERSION' | 'ENTITY_VERSION' | 'IDEA',
    artifactId: string,
    usedResources: Record<string, unknown> | undefined,
  ): Promise<void> {
    if (!usedResources) return;
    const project = await this.projects.resolve(projectRef);
    const usages: Array<{
      type: 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE';
      id: string;
      version?: number;
      usage?: Record<string, unknown>;
    }> = [];

    const skills = asArray(usedResources.skills);
    if (skills.length > 4) {
      throw storyError(
        'VALIDATION_ERROR',
        'At most 4 skills may be used per task',
      );
    }
    for (const entry of skills) {
      const id = resourceId(entry);
      const version =
        entry && typeof entry === 'object'
          ? (entry as Record<string, unknown>).version
          : undefined;
      if (!id || typeof version !== 'number') {
        throw storyError('VALIDATION_ERROR', 'Skill id/version is invalid');
      }
      const skill = await this.resources.getSkill(project.id, id);
      if (!skill || skill.version !== version || skill.domain !== 'STORY') {
        throw storyError(
          'VALIDATION_ERROR',
          'Skill id/version is not allowed',
          { id, version },
        );
      }
      usages.push({ type: 'SKILL', id: skill.id, version: skill.version });
    }

    for (const entry of asArray(usedResources.ideas)) {
      const id = resourceId(entry);
      if (!id || !(await this.resources.getIdea(project.id, id))) {
        throw storyError('VALIDATION_ERROR', 'Idea reference is invalid', {
          id,
        });
      }
      usages.push({ type: 'IDEA', id });
    }

    for (const entry of asArray(usedResources.motifs)) {
      const id = resourceId(entry);
      const motif = id ? await this.resources.getMotif(project.id, id) : null;
      if (!id || !motif) {
        throw storyError('VALIDATION_ERROR', 'Motif reference is invalid', {
          id,
        });
      }
      const usage =
        entry && typeof entry === 'object'
          ? (entry as Record<string, unknown>)
          : {};
      usages.push({ type: 'MOTIF', id: motif.id, usage });
    }

    for (const entry of asArray(usedResources.styles)) {
      const id = resourceId(entry);
      const style = id ? await this.resources.getStyle(project.id, id) : null;
      if (!id || !style) {
        throw storyError('VALIDATION_ERROR', 'Style reference is invalid', {
          id,
        });
      }
      usages.push({ type: 'STYLE', id: style.id });
    }

    await this.resources.addUsage(project.id, artifactType, artifactId, usages);
  }

  private categoriesForTask(taskType: string): string[] {
    const normalized = taskType.toUpperCase();
    if (normalized.includes('OUTLINE')) {
      return ['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'POV', 'CONTINUITY'];
    }
    if (normalized.includes('CRITIQUE')) return ['CRITIQUE', 'CONTINUITY'];
    if (normalized.includes('REWRITE') || normalized.includes('REVISION')) {
      return ['REVISION', 'STYLE', 'CONTINUITY'];
    }
    return ['CHAPTER_WRITING', 'SCENE_WRITING', 'POV', 'XIANXIA_AUTHENTICITY'];
  }

  private requiresStyle(taskType: string): boolean {
    const normalized = taskType.toUpperCase();
    return [
      'WRITE',
      'CHAPTER',
      'SCENE',
      'PROSE',
      'REWRITE',
      'REVISION',
      'CRITIQUE',
      'DIALOGUE',
    ].some((token) => normalized.includes(token));
  }

  private ideaScopesForTask(
    taskType: string,
  ): Array<'GENERAL' | 'WORLD_INITIAL' | 'MOTIF' | 'SCENE'> {
    const normalized = taskType.toUpperCase();
    if (
      ['WORLD_INITIAL', 'WORLD_BOOTSTRAP', 'PROJECT_CREATE', 'CONCEPT'].some(
        (token) => normalized.includes(token),
      )
    ) {
      return ['GENERAL', 'WORLD_INITIAL'];
    }
    if (this.requiresStyle(taskType)) return ['GENERAL', 'SCENE'];
    return ['GENERAL', 'MOTIF'];
  }
}
