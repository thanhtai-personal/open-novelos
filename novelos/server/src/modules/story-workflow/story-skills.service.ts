import { Injectable } from '@nestjs/common';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  contextualRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';
import {
  compareValues,
  EMPTY_USAGE,
  mergeLoadEvents,
  paginate,
  skillIndexing,
  StoryResourceListOptions,
  usageIndex,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { builtInGlobalChapterSkill } from '@server/root/modules/story-workflow/builtin-chapter-skill-catalog';
import {
  storyResourceApiScope,
  storyResourceScopeBoost,
} from '@server/root/modules/story-workflow/story-resource-scope.util';

@Injectable()
export class StorySkillsService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resources: StoryResourcesDataAccess,
  ) {}

  async search(
    projectRef: string,
    query: string,
    categories: string[] = [],
    limit = 8,
  ) {
    const project = await this.projects.resolve(projectRef);
    // An explicit canonical lookup may repair only absent, built-in GLOBAL
    // chapter skills. General search never mutates the catalog.
    const exactBuiltInSlug = query.trim();
    if (builtInGlobalChapterSkill(exactBuiltInSlug)) {
      await this.resources.restoreMissingBuiltInGlobalChapterSkill(
        exactBuiltInSlug,
      );
    }
    // Search is independent of inventory pages and never hydrates skill bodies.
    const rows = await this.resources.searchSkillCatalog(
      project.id,
      project.owner_user_id,
      query,
      categories,
      Math.max(40, limit * 6),
    );
    const ids = rows.map((row) => row.id);
    const [usages, feedback, loadCounts] = await Promise.all([
      this.resources.usageForSkillIds(project.id, ids),
      this.resources.feedbackForSkillIds(project.id, ids),
      this.resources.loadEventCountsForSkillIds(project.id, ids),
    ]);
    const usage = usageIndex(usages, feedback);
    mergeLoadEvents(usage, loadCounts);
    const skills = rows
      .filter((row) => row.status === 'ACTIVE')
      .filter((row) => !categories.length || categories.includes(row.category))
      .map((row) => {
        const stats = usage.get(row.id) ?? EMPTY_USAGE;
        const indexing = skillIndexing(row);
        const positiveRelevance = textRelevanceScore(query, [
          row.name,
          row.description,
          row.category,
          row.tags.join(' '),
          indexing.keywords.join(' '),
          indexing.triggerPhrases.join(' '),
          indexing.taskTypes.join(' '),
          indexing.writingFacets.join(' '),
          'skill',
        ]);
        const negativeRelevance = textRelevanceScore(
          query,
          indexing.negativeTriggers,
        );
        const semanticRelevance = Math.max(
          0,
          positiveRelevance - negativeRelevance * 2,
        );
        return {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          version: row.version,
          tags: row.tags,
          scope: storyResourceApiScope(row.resource_scope),
          sourceRef: row.source_ref,
          sourceHash: row.source_hash,
          usedIn: stats.usedIn,
          usageCount: stats.usageCount,
          approvalCount: stats.approvalCount,
          rejectionCount: stats.rejectionCount,
          positiveFeedbackCount: stats.positiveFeedbackCount,
          negativeFeedbackCount: stats.negativeFeedbackCount,
          neutralFeedbackCount: stats.neutralFeedbackCount,
          unknownFeedbackCount: stats.unknownFeedbackCount,
          lastUsedAt: stats.lastUsedAt,
          relevanceScore: contextualRankingScore({
            semanticRelevance,
            contextRelevance: 0,
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
            structuralAdjustment: storyResourceScopeBoost(row.resource_scope),
          }),
          matched: semanticRelevance > 0,
          priority: row.priority,
          reasons: [
            ...(semanticRelevance > 0 ? ['metadata-match'] : []),
            ...(indexing.taskTypes.length
              ? [`task-types:${indexing.taskTypes.join(',')}`]
              : []),
            ...(negativeRelevance > 0 ? ['negative-trigger-penalty'] : []),
          ],
        };
      })
      .filter((row) => row.matched || !query.trim())
      .sort(
        (left, right) =>
          right.relevanceScore - left.relevanceScore ||
          right.priority - left.priority,
      )
      .slice(0, limit)
      .map((candidate) => {
        const { priority, matched, ...row } = candidate;
        void priority;
        void matched;
        return row;
      });
    await this.resources.recordEvents(
      project.id,
      'RETRIEVED',
      skills.map((skill) => ({
        type: 'SKILL' as const,
        id: skill.id,
        version: skill.version,
      })),
      { query },
    );
    // A missing exact named GLOBAL skill is not a pagination failure.
    // Inspect only the requested slug under the same visibility boundary.
    const exactSlug = /^novelos-[a-z0-9-]+$/u.test(query.trim())
      ? query.trim()
      : null;
    let searchStatus:
      | 'MATCHED'
      | 'NO_MATCHES'
      | 'FILTERED_BY_STATUS'
      | 'FILTERED_BY_CATEGORY'
      | 'GLOBAL_CATALOG_SYNC_REQUIRED' = skills.length
      ? 'MATCHED'
      : 'NO_MATCHES';
    if (!skills.length && exactSlug) {
      const availability = await this.resources.inspectSkillAvailability(
        project.id,
        project.owner_user_id,
        exactSlug,
      );
      if (availability.some((row) => row.status === 'ACTIVE')) {
        searchStatus = 'FILTERED_BY_CATEGORY';
      } else if (availability.length) {
        searchStatus = 'FILTERED_BY_STATUS';
      } else if (
        new Set([
          'novelos-scene-beat-planning',
          'novelos-fiction-critic',
          'novelos-writing-evaluation-memory',
          'novelos-novel-writing',
          'novelos-prose-editing-rewrite',
        ]).has(exactSlug)
      ) {
        searchStatus = 'GLOBAL_CATALOG_SYNC_REQUIRED';
      }
    }
    return {
      skills,
      searchStatus,
      searchGuidance:
        searchStatus === 'GLOBAL_CATALOG_SYNC_REQUIRED'
          ? 'The expected GLOBAL chapter skill is missing from the visible Cloud catalog. Verify source sync independently; do not infer pagination loss.'
          : undefined,
    };
  }

  async list(projectRef: string, options: StoryResourceListOptions = {}) {
    const project = await this.projects.resolve(projectRef);
    // Usage-derived ordering is retained as an explicit compatibility path.
    // All ordinary inventory sorts are pushed down to the database.
    const usageSort =
      options.sortBy === 'usageCount' || options.sortBy === 'lastUsedAt';
    const inventory = usageSort
      ? {
          rows: await this.resources.listSkillCatalog(
            project.id,
            project.owner_user_id,
          ),
          total: 0,
        }
      : await this.resources.pageSkillCatalog(
          project.id,
          project.owner_user_id,
          options,
        );
    const skillRows = inventory.rows;
    const ids = skillRows.map((row) => row.id);
    const [usages, feedback, loadCounts] = await Promise.all([
      this.resources.usageForSkillIds(project.id, ids),
      this.resources.feedbackForSkillIds(project.id, ids),
      this.resources.loadEventCountsForSkillIds(project.id, ids),
    ]);
    const usage = usageIndex(usages, feedback);
    mergeLoadEvents(usage, loadCounts);
    const rows = skillRows
      .filter(
        (row) =>
          !options.statuses?.length || options.statuses.includes(row.status),
      )
      .filter(
        (row) =>
          !options.categories?.length ||
          options.categories.includes(row.category),
      )
      .filter(
        (row) =>
          !options.tags?.length ||
          options.tags.some((tag) => row.tags.includes(tag)),
      )
      .map((row) => {
        const stats = usage.get(row.id) ?? EMPTY_USAGE;
        return {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          status: row.status,
          version: row.version,
          tags: row.tags,
          priority: row.priority,
          scope: storyResourceApiScope(row.resource_scope),
          sourceRef: row.source_ref,
          sourceHash: row.source_hash,
          promotionStatus: row.promotion_status,
          createdByType: row.created_by_type,
          usedIn: stats.usedIn,
          usageCount: stats.usageCount,
          approvalCount: stats.approvalCount,
          rejectionCount: stats.rejectionCount,
          positiveFeedbackCount: stats.positiveFeedbackCount,
          negativeFeedbackCount: stats.negativeFeedbackCount,
          neutralFeedbackCount: stats.neutralFeedbackCount,
          unknownFeedbackCount: stats.unknownFeedbackCount,
          lastUsedAt: stats.lastUsedAt,
          updatedAt: row.updated_at,
        };
      });
    if (usageSort) {
      const sortOrder = options.sortOrder ?? 'asc';
      rows.sort(
        (left, right) =>
          compareValues(
            options.sortBy === 'usageCount' ? left.usageCount : left.lastUsedAt,
            options.sortBy === 'usageCount'
              ? right.usageCount
              : right.lastUsedAt,
            sortOrder,
          ) || left.id.localeCompare(right.id),
      );
      const page = paginate(rows, options);
      return { skills: page.items, pagination: page.pagination };
    }
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
    const totalPages = Math.ceil(inventory.total / pageSize);
    return {
      skills: rows,
      pagination: {
        page,
        pageSize,
        total: inventory.total,
        totalPages,
        hasNext: page < totalPages,
      },
    };
  }

  async get(
    projectRef: string,
    skillId: string,
    referencePath?: string,
    purpose?: 'CREATIVE' | 'ADMIN',
  ) {
    const project = await this.projects.resolve(projectRef);
    const [row, usages, feedback] = await Promise.all([
      this.resources.getSkill(project.id, skillId, project.owner_user_id),
      this.resources.listUsage(project.id, 'SKILL'),
      this.resources.listFeedback(project.id, 'SKILL'),
    ]);
    if (!row) throw storyError('NOT_FOUND', 'Story skill was not found');
    const referenceFiles = row.reference_files_json ?? {};
    if (
      referencePath !== undefined &&
      !Object.prototype.hasOwnProperty.call(referenceFiles, referencePath)
    ) {
      throw storyError('NOT_FOUND', 'Story skill reference was not found');
    }
    const usageIndexForSkill = usageIndex(usages, feedback);
    const loadCounts = await this.resources.loadEventCountsForSkillIds(
      project.id,
      [row.id],
    );
    mergeLoadEvents(usageIndexForSkill, loadCounts);
    const usage = usageIndexForSkill.get(row.id) ?? EMPTY_USAGE;
    const result = {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      version: row.version,
      scope: storyResourceApiScope(row.resource_scope),
      authority: 'CRAFT_INSTRUCTION',
      ...(!referencePath ? { instructionMd: row.instruction_md.trim() } : {}),
      truncated: false,
      referencePaths: Object.keys(referenceFiles).sort(),
      ...(referencePath !== undefined
        ? { referencePath, referenceMd: referenceFiles[referencePath] }
        : {}),
      inputSchema: row.input_schema_json,
      outputSchema: row.output_schema_json,
      tags: row.tags,
      sourceRef: row.source_ref,
      sourceHash: row.source_hash,
      ...usage,
    };
    const selectedSkill = [
      { type: 'SKILL' as const, id: row.id, version: row.version },
    ];
    if (purpose === 'ADMIN') {
      // Admin loads (statistics, audit, skill editing) are recorded
      // separately and never count toward usageCount.
      await this.resources.recordEvents(
        project.id,
        'LOADED_ADMIN',
        selectedSkill,
      );
    } else {
      await Promise.all([
        this.resources.recordEvents(project.id, 'SELECTED', selectedSkill),
        this.resources.recordEvents(project.id, 'LOADED', selectedSkill),
      ]);
    }
    return result;
  }
}
