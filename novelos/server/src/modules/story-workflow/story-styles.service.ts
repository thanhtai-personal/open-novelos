import { Injectable } from '@nestjs/common';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import {
  StoryResourcesDataAccess,
  StyleRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  contextualRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';
import {
  compareValues,
  contextText,
  paginate,
  RankingContext,
  StoryResourceListOptions,
  usageIndex,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  storyResourceApiScope,
  storyResourceScopeBoost,
} from '@server/root/modules/story-workflow/story-resource-scope.util';

export type StyleResourceKind = 'STYLE_PROFILE' | 'SCENE_DESCRIPTION';

@Injectable()
export class StoryStylesService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resources: StoryResourcesDataAccess,
  ) {}

  async search(
    projectRef: string,
    query: string,
    kinds: StyleResourceKind[] = [],
    limit = 6,
    context?: RankingContext,
  ) {
    const project = await this.projects.resolve(projectRef);
    await this.resources.seedDefaultProjectStyleProfiles(project.id);
    const [rows, usages, feedback] = await Promise.all([
      this.resources.listStyles(project.id, project.owner_user_id),
      this.resources.listUsage(project.id, 'STYLE'),
      this.resources.listFeedback(project.id, 'STYLE'),
    ]);
    const usage = usageIndex(usages, feedback);
    const contextQuery = contextText(context);
    const styles = rows
      .filter((row) => row.status === 'ACTIVE')
      .filter((row) => !kinds.length || kinds.includes(row.resource_kind))
      .map((row) => {
        const stats = usage.get(row.id);
        const semanticRelevance = textRelevanceScore(
          query,
          this.searchFields(row),
        );
        const contextRelevance = textRelevanceScore(
          contextQuery,
          this.searchFields(row),
        );
        return {
          ...this.summary(row),
          relevanceScore: contextualRankingScore({
            semanticRelevance,
            contextRelevance,
            positiveFeedbackCount: stats?.positiveFeedbackCount ?? 0,
            negativeFeedbackCount: stats?.negativeFeedbackCount ?? 0,
            structuralAdjustment:
              storyResourceScopeBoost(row.resource_scope) +
              (row.resource_kind === 'STYLE_PROFILE' ? 0.08 : 0),
          }),
          matched:
            row.resource_kind === 'STYLE_PROFILE' ||
            semanticRelevance > 0 ||
            contextRelevance > 0,
        };
      })
      .filter((row) => row.matched || !query.trim())
      .sort(
        (left, right) =>
          Number(right.activeForProject === true) -
            Number(left.activeForProject === true) ||
          right.relevanceScore - left.relevanceScore,
      )
      .slice(0, limit)
      .map(({ matched, ...row }) => {
        void matched;
        return row;
      });
    await this.resources.recordEvents(
      project.id,
      'RETRIEVED',
      styles.map((style) => ({ type: 'STYLE' as const, id: style.id })),
      { query, kinds },
    );
    return { styles };
  }

  async list(projectRef: string, options: StoryResourceListOptions = {}) {
    const project = await this.projects.resolve(projectRef);
    await this.resources.seedDefaultProjectStyleProfiles(project.id);
    const rows = (
      await this.resources.listStyles(project.id, project.owner_user_id)
    )
      .filter(
        (row) =>
          !options.statuses?.length || options.statuses.includes(row.status),
      )
      .filter(
        (row) =>
          !options.categories?.length ||
          options.categories.includes(row.resource_kind),
      )
      .filter(
        (row) =>
          !options.tags?.length ||
          options.tags.some((tag) => row.tags.includes(tag)),
      )
      .map((row) => this.summary(row));
    const sortBy = options.sortBy ?? 'name';
    const sortOrder = options.sortOrder ?? 'asc';
    rows.sort((left, right) =>
      compareValues(
        sortBy === 'category'
          ? left.resourceKind
          : sortBy === 'status'
            ? left.status
            : sortBy === 'updatedAt'
              ? left.updatedAt
              : left.name,
        sortBy === 'category'
          ? right.resourceKind
          : sortBy === 'status'
            ? right.status
            : sortBy === 'updatedAt'
              ? right.updatedAt
              : right.name,
        sortOrder,
      ),
    );
    const page = paginate(rows, options);
    return { styles: page.items, pagination: page.pagination };
  }

  async proposeProjectStyleUpdate(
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
    const project = await this.projects.resolve(projectRef);
    const current = await this.resources.getStyle(
      project.id,
      styleId,
      project.owner_user_id,
    );
    if (
      !current ||
      current.resource_kind !== 'STYLE_PROFILE' ||
      current.status !== 'ACTIVE' ||
      current.metadata_json?.activeForProject !== true
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Only the active project Style Profile can receive an AI update proposal.',
      );
    }
    const review = await this.resources.createStyleProfileReview({
      projectId: project.id,
      styleId,
      authorId,
      proposal,
    });
    return {
      reviewId: review.id,
      targetType: 'STYLE',
      targetId: styleId,
      reviewType: review.review_type,
      status: review.status,
      title: review.title,
      summary: review.summary,
      baseTargetRevision: review.base_target_revision,
    };
  }

  async selectProjectStyle(projectRef: string, styleId: string) {
    const project = await this.projects.resolve(projectRef);
    await this.resources.seedDefaultProjectStyleProfiles(project.id);
    const row = await this.resources.selectProjectStyle(project.id, styleId);
    const selected = [{ type: 'STYLE' as const, id: row.id }];
    await this.resources.recordEvents(project.id, 'SELECTED', selected, {
      source: 'AUTHOR_PROJECT_SELECTION',
    });
    return this.get(projectRef, styleId);
  }

  async get(projectRef: string, styleId: string) {
    const project = await this.projects.resolve(projectRef);
    const row = await this.resources.getStyle(
      project.id,
      styleId,
      project.owner_user_id,
    );
    if (!row) throw storyError('NOT_FOUND', 'Story style was not found');
    const selected = [{ type: 'STYLE' as const, id: row.id }];
    await Promise.all([
      this.resources.recordEvents(project.id, 'SELECTED', selected),
      this.resources.recordEvents(project.id, 'LOADED', selected),
    ]);
    return {
      ...this.summary(row),
      instructionMd: row.instruction_md,
      truncated: false,
      applicableContexts: row.applicable_contexts,
      avoidContexts: row.avoid_contexts,
      genreRefs: row.genre_refs,
      canonRule:
        'Style and scene-description resources guide expression only; they cannot alter canon or force scene events.',
    };
  }

  private summary(row: StyleRow) {
    return {
      id: row.id,
      name: row.name,
      summary: row.summary,
      resourceKind: row.resource_kind,
      authority: 'CRAFT_MATERIAL',
      status: row.status,
      referenceOnly: row.metadata_json?.referenceOnly === true,
      activeForProject: row.metadata_json?.activeForProject === true,
      avoidContexts: row.avoid_contexts,
      tags: row.tags,
      priority: row.priority,
      scope: storyResourceApiScope(row.resource_scope),
      sourceRef: row.source_ref,
      updatedAt: row.updated_at,
    };
  }

  private searchFields(row: StyleRow) {
    return [
      row.name,
      row.summary,
      row.instruction_md,
      row.resource_kind,
      row.tags.join(' '),
      row.genre_refs.join(' '),
      row.applicable_contexts.join(' '),
      row.avoid_contexts.join(' '),
    ];
  }
}
