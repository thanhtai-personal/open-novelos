import { SearchStorySkillsDto } from '@server/root/modules/story-workflow/dto/search-story-skills.dto';
import { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';
import { CreateProjectSkillVersionDto } from '@server/root/modules/story-workflow/dto/create-project-skill-version.dto';
import { ProjectSkillPromotionRequestDto } from '@server/root/modules/story-workflow/dto/project-skill-promotion-request.dto';
import { ListStoryResourcesDto } from '@server/root/modules/story-workflow/dto/list-story-resources.dto';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { ProjectSkillsService } from '@server/root/modules/story-workflow/project-skills.service';
import { StorySkillRoutingService } from '@server/root/modules/story-workflow/story-skill-routing.service';
import { hashChatSessionId } from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';
import {
  path,
  queryString,
  uuidPath,
} from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import type {
  AuthorMcpHandlerContext,
  AuthorMcpHandler,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

export function createSkillHandlers(deps: {
  resources: StoryResourcesService;
  projectSkills: ProjectSkillsService;
  skillRouting: StorySkillRoutingService;
}) {
  return {
    searchStorySkills: async ({
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(SearchStorySkillsDto, payload);
      return deps.resources.searchSkills(
        projectId,
        dto.query,
        dto.categories,
        dto.limit,
      );
    },
    createProjectSkill: async ({
      input,
      projectId,
      payload,
      principal,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.projectSkills.create(
        projectId,
        principal,
        await validateOperation(CreateProjectSkillDto, payload),
        input.idempotencyKey ?? '',
      );
    },
    createProjectSkillVersion: async ({
      input,
      projectId,
      payload,
      principal,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.projectSkills.version(
        projectId,
        uuidPath(input, 'skillId'),
        principal,
        await validateOperation(CreateProjectSkillVersionDto, payload),
        input.idempotencyKey ?? '',
      );
    },
    archiveProjectSkill: async ({
      input,
      projectId,
      principal,
    }: AuthorMcpHandlerContext) => {
      return deps.projectSkills.archive(
        projectId,
        uuidPath(input, 'skillId'),
        principal,
      );
    },
    requestProjectSkillPromotion: async ({
      input,
      projectId,
      payload,
      principal,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const dto = await validateOperation(
        ProjectSkillPromotionRequestDto,
        payload,
      );
      return deps.projectSkills.requestPromotion(
        projectId,
        uuidPath(input, 'skillId'),
        principal,
        dto.note,
      );
    },
    listSkills: async ({
      projectId,
      payload,
      query,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      // Older MCP clients send query.page; canonical requests use payload.
      // Keep the payload authoritative when both shapes are supplied.
      return deps.resources.listSkills(
        projectId,
        await validateOperation(ListStoryResourcesDto, {
          ...query,
          ...payload,
        }),
      );
    },
    getStorySkill: async ({
      user,
      input,
      projectId,
      query,
    }: AuthorMcpHandlerContext) => {
      // purpose=ADMIN marks a load for statistics, audit, or skill editing.
      // Such loads are recorded as LOADED_ADMIN and never count toward
      // usageCount. Anything else (including an absent purpose) is creative.
      const purpose =
        queryString(query, 'purpose') === 'ADMIN' ? 'ADMIN' : undefined;
      const skill = await deps.resources.getSkill(
        projectId,
        path(input, 'skillId'),
        queryString(query, 'referencePath'),
        purpose,
      );
      if (input.session && !queryString(query, 'referencePath')) {
        await deps.skillRouting.recordSkillRead(
          {
            projectId,
            userId: user.id,
            oauthClientId: input.session.oauthClientId,
            chatSessionHash: hashChatSessionId(input.session.chatSessionId),
          },
          skill as { id: string; version: number },
        );
      }
      return skill;
    },
  } satisfies Partial<Record<AuthorMcpOperation, AuthorMcpHandler>>;
}
