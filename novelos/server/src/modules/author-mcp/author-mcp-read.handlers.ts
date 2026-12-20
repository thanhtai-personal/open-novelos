import { BadRequestException } from '@nestjs/common';
import { PrepareStoryContextDto } from '@server/root/modules/story-workflow/dto/prepare-story-context.dto';
import { PrepareOutlineContextDto } from '@server/root/modules/story-workflow/dto/prepare-outline-context.dto';
import { ClassifyStoryGapDto } from '@server/root/modules/story-workflow/dto/classify-story-gap.dto';
import { GetOutlineTreeDto } from '@server/root/modules/story-workflow/dto/get-outline-tree.dto';
import { SearchStoryDto } from '@server/root/modules/story-workflow/dto/search-story.dto';
import { SearchStoryGraphDto } from '@server/root/modules/story-workflow/dto/search-story-graph.dto';
import { ListStoryChaptersDto } from '@server/root/modules/story-workflow/dto/list-story-chapters.dto';
import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';
import { StoryChaptersReadService } from '@server/root/modules/story-workflow/story-chapters-read.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { classifyStoryGap } from '@server/root/modules/story-workflow/story-gap-resolution.policy';
import { isOutlineRelatedTask } from '@server/root/modules/story-workflow/outline-language-routing.policy';
import { resolveAuthorConversation } from '@server/root/modules/story-workflow/author-conversation.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  outlineCapabilities,
  path,
  queryInteger,
  queryString,
  readSession,
  requiredUuid,
} from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import type {
  AuthorMcpHandlerContext,
  AuthorMcpHandler,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

export function createReadHandlers(deps: {
  context: StoryContextService;
  chapters: StoryChaptersReadService;
  resources: StoryResourcesService;
}) {
  return {
    prepareStoryContext: async ({
      user,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(PrepareStoryContextDto, payload);
      const context = await deps.context.prepare(projectId, dto);
      const authorConversation = resolveAuthorConversation({
        authorConversationConsent:
          user.vietnameseAuthorConversationEnabled === true,
        latestAuthorMessage: dto.query,
        conversationLanguage: dto.conversationLanguage,
        authorLanguage: dto.authorLanguage,
        projectDefaultLanguage: dto.projectDefaultLanguage,
      });
      const outlineTask = isOutlineRelatedTask(dto);
      const proseTask =
        /write|chapter|scene|prose|rewrite|revision|critique|dialogue/iu.test(
          dto.taskType.trim(),
        );
      if (!outlineTask && !proseTask) return { ...context, authorConversation };
      const toolset = await deps.resources.prepareToolset(projectId, {
        taskType: dto.taskType,
        query: dto.query?.trim() || dto.taskType,
        outputLanguage: dto.outputLanguage,
        projectStyleProfile: dto.projectStyleProfile,
        targetDocumentType: dto.targetDocumentType,
      });
      return {
        ...context,
        authorConversation,
        styleProfile: toolset.projectStyleOverrides?.[0] ?? null,
        ...(outlineTask
          ? { outlineCapabilities: outlineCapabilities(toolset) }
          : {}),
      };
    },
    prepareOutlineContext: async ({
      user,
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(PrepareOutlineContextDto, payload);
      const context = await deps.context.prepareOutlineContext(
        projectId,
        dto,
        readSession(input.session),
      );
      const authorConversation = resolveAuthorConversation({
        authorConversationConsent:
          user.vietnameseAuthorConversationEnabled === true,
        latestAuthorMessage: dto.query?.trim() || dto.scope,
        conversationLanguage: dto.conversationLanguage,
        authorLanguage: dto.authorLanguage,
        projectDefaultLanguage: dto.projectDefaultLanguage,
      });
      const toolset = await deps.resources.prepareToolset(projectId, {
        taskType: 'outline_edit',
        query: dto.query?.trim() || dto.scope,
        outputLanguage: dto.outputLanguage,
        projectStyleProfile: dto.projectStyleProfile,
      });
      return {
        ...context,
        authorConversation,
        styleProfile: toolset.projectStyleOverrides?.[0] ?? null,
        outlineCapabilities: outlineCapabilities(toolset),
      };
    },
    classifyStoryGap: async ({
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return classifyStoryGap(
        await validateOperation(ClassifyStoryGapDto, payload),
      );
    },
    searchStoryKnowledge: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.context.search(
        projectId,
        await validateOperation(SearchStoryDto, payload),
      );
    },
    searchStoryGraph: async ({
      projectId,
      payload,
      query,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.context.searchGraph(
        projectId,
        await validateOperation(SearchStoryGraphDto, {
          ...query,
          ...payload,
        }),
      );
    },
    getStoryDocument: async ({
      input,
      projectId,
      query,
    }: AuthorMcpHandlerContext) => {
      const chapterBranch = queryString(query, 'chapterBranch');
      if (
        chapterBranch &&
        !['CURRENT', 'APPROVED', 'ORIGINAL'].includes(chapterBranch)
      ) {
        throw storyError(
          'VALIDATION_ERROR',
          'chapterBranch must be CURRENT, APPROVED, or ORIGINAL',
        );
      }
      return deps.context.getDocument(
        projectId,
        path(input, 'documentId'),
        queryString(query, 'chapterId'),
        queryString(query, 'query'),
        queryInteger(query, 'maxChars'),
        readSession(input.session),
        chapterBranch === 'APPROVED' || chapterBranch === 'ORIGINAL'
          ? chapterBranch
          : 'CURRENT',
        queryInteger(query, 'contentOffset'),
        query.auditGraph === true,
        queryInteger(query, 'contentJsonOffset'),
      );
    },
    getStoryEntity: async ({
      input,
      projectId,
      query,
    }: AuthorMcpHandlerContext) => {
      return deps.context.getEntity(
        projectId,
        path(input, 'entityId'),
        readSession(input.session),
        {
          contentOffset: queryInteger(query, 'contentOffset'),
          dataJsonOffset: queryInteger(query, 'dataJsonOffset'),
          maxChars: queryInteger(query, 'maxChars'),
          expectedRevision: queryString(query, 'expectedRevision'),
        },
      );
    },
    getStoryProgress: async ({ projectId }: AuthorMcpHandlerContext) => {
      return deps.context.getProgress(projectId);
    },
    listStoryChapters: async ({
      projectId,
      query,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.chapters.list(
        projectId,
        await validateOperation(ListStoryChaptersDto, query, 'query'),
      );
    },
    getOutlineTree: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.context.getOutlineTree(
        projectId,
        await validateOperation(GetOutlineTreeDto, payload),
      );
    },
    getActiveOutline: async ({ projectId, query }: AuthorMcpHandlerContext) => {
      return deps.context.getActiveOutline(
        projectId,
        queryString(query, 'chapterId'),
        queryString(query, 'query'),
        queryInteger(query, 'maxChars'),
      );
    },
    getOutlineRefinementChildren: async ({
      projectId,
      query,
    }: AuthorMcpHandlerContext) => {
      const parentDocumentId = requiredUuid(
        query.parentDocumentId,
        'parentDocumentId',
      );
      const parentVersionId = requiredUuid(
        query.parentVersionId,
        'parentVersionId',
      );
      const parentStableId = queryString(query, 'parentStableId');
      if (!parentStableId) {
        throw new BadRequestException({
          code: 'MCP_OPERATION_QUERY_INVALID',
          message: 'Missing query parameter: parentStableId',
          details: { field: 'parentStableId' },
        });
      }
      return deps.context.getOutlineRefinementChildren(
        projectId,
        parentDocumentId,
        parentVersionId,
        parentStableId,
        query.includeStale === true,
      );
    },
    getRecentManuscript: async ({
      projectId,
      query,
    }: AuthorMcpHandlerContext) => {
      return deps.context.getRecentManuscript(
        projectId,
        queryInteger(query, 'limit') ?? 2,
        queryString(query, 'chapterId'),
        queryInteger(query, 'maxChars'),
      );
    },
  } satisfies Partial<Record<AuthorMcpOperation, AuthorMcpHandler>>;
}
