import { BadRequestException } from '@nestjs/common';
import { GptTaskDispatchDto } from '@server/root/modules/story-workflow/dto/gpt-task-dispatch.dto';
import { SearchIdeasDto } from '@server/root/modules/story-workflow/dto/search-ideas.dto';
import { SearchMotifsDto } from '@server/root/modules/story-workflow/dto/search-motifs.dto';
import { ListStoryResourcesDto } from '@server/root/modules/story-workflow/dto/list-story-resources.dto';
import { GptTaskDispatcherService } from '@server/root/modules/story-workflow/gpt-task-dispatcher.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { path } from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import type {
  AuthorMcpHandlerContext,
  AuthorMcpHandler,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

export function createResourceHandlers(deps: {
  dispatcher: GptTaskDispatcherService;
  resources: StoryResourcesService;
  styleData: StoryResourcesDataAccess;
}) {
  return {
    createProjectStyle: async ({
      projectId,
      payload,
    }: AuthorMcpHandlerContext) => {
      const { name, summary, instructionMd, tags } = payload;
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 160 ||
        typeof summary !== 'string' ||
        summary.length > 2048 ||
        typeof instructionMd !== 'string' ||
        !instructionMd.trim() ||
        !Array.isArray(tags) ||
        tags.length > 30 ||
        tags.some((tag) => typeof tag !== 'string' || tag.length > 80)
      ) {
        throw new BadRequestException('Invalid project style payload');
      }
      return deps.styleData.createProjectStyle(projectId, {
        name,
        summary,
        instructionMd,
        tags: tags as string[],
      });
    },
    createProjectSceneSample: async ({
      projectId,
      payload,
    }: AuthorMcpHandlerContext) => {
      const { name, summary, bodyMd, sceneType } = payload;
      const stringList = (value: unknown, max: number) =>
        Array.isArray(value) &&
        value.length <= max &&
        value.every((item) => typeof item === 'string' && item.length <= 120);
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 160 ||
        typeof summary !== 'string' ||
        summary.length > 2048 ||
        typeof bodyMd !== 'string' ||
        !bodyMd.trim() ||
        bodyMd.length > 40000 ||
        typeof sceneType !== 'string' ||
        !sceneType.trim() ||
        sceneType.length > 80 ||
        !stringList(payload.searchTerms, 20) ||
        !stringList(payload.facets, 20) ||
        !stringList(payload.useWhen, 20) ||
        !stringList(payload.tags, 30)
      ) {
        throw new BadRequestException('Invalid project scene sample payload');
      }
      return deps.styleData.createProjectSceneSample(projectId, {
        name,
        summary,
        bodyMd,
        sceneType,
        searchTerms: payload.searchTerms as string[],
        facets: payload.facets as string[],
        useWhen: payload.useWhen as string[],
        tags: payload.tags as string[],
      });
    },
    dispatchGptTask: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.dispatcher.dispatch(
        projectId,
        await validateOperation(GptTaskDispatchDto, payload),
      );
    },
    searchIdeas: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(SearchIdeasDto, payload);
      return deps.resources.searchIdeas(
        projectId,
        dto.query,
        dto.tags,
        dto.status,
        dto.limit,
      );
    },
    listIdeas: async ({
      projectId,
      payload,
      query,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      // Older MCP clients send query.page; canonical requests use payload.
      // Keep the payload authoritative when both shapes are supplied.
      return deps.resources.listIdeas(
        projectId,
        await validateOperation(ListStoryResourcesDto, {
          ...query,
          ...payload,
        }),
      );
    },
    getIdea: async ({
      input,
      projectId,
      query,
      payload,
    }: AuthorMcpHandlerContext) => {
      return deps.resources.getIdea(projectId, path(input, 'ideaId'), {
        contentOffset: (payload.contentOffset ?? query.contentOffset) as
          | number
          | undefined,
        maxChars: (payload.maxChars ?? query.maxChars) as number | undefined,
        expectedRevision: (payload.expectedRevision ??
          query.expectedRevision) as string | undefined,
      });
    },
    searchMotifs: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(SearchMotifsDto, payload);
      return deps.resources.searchMotifs(
        projectId,
        dto.query,
        dto.categories,
        dto.excludeRecentlyUsed,
        dto.limit,
      );
    },
    listMotifs: async ({
      projectId,
      payload,
      query,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      // Older MCP clients send query.page; canonical requests use payload.
      // Keep the payload authoritative when both shapes are supplied.
      return deps.resources.listMotifs(
        projectId,
        await validateOperation(ListStoryResourcesDto, {
          ...query,
          ...payload,
        }),
      );
    },
    getMotif: async ({
      input,
      projectId,
      query,
      payload,
    }: AuthorMcpHandlerContext) => {
      return deps.resources.getMotif(projectId, path(input, 'motifId'), {
        contentOffset: (payload.contentOffset ?? query.contentOffset) as
          | number
          | undefined,
        maxChars: (payload.maxChars ?? query.maxChars) as number | undefined,
        expectedRevision: (payload.expectedRevision ??
          query.expectedRevision) as string | undefined,
      });
    },
  } satisfies Partial<Record<AuthorMcpOperation, AuthorMcpHandler>>;
}
