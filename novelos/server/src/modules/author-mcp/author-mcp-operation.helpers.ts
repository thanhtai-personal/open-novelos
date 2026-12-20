import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { OperationInput } from '@server/root/modules/author-mcp/author-mcp-operation.types';
import { hashChatSessionId } from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';
import type { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';

export function requiredUuid(value: unknown, field: string): string {
    if (typeof value !== 'string' || !isUUID(value)) {
      throw new BadRequestException({
        code: 'MCP_REVIEW_INPUT_INVALID',
        message: `${field} must be a UUID.`,
        details: { field },
      });
    }
    return value;
  }

export function readSession(session?: OperationInput['session'], userId?: string) {
    if (!session?.oauthClientId || !session.chatSessionId) return undefined;
    return {
      oauthClientId: session.oauthClientId,
      chatSessionHash: hashChatSessionId(session.chatSessionId),
      ...(userId ? { userId } : {}),
    };
  }

export function outlineCapabilities(
    toolset: Awaited<ReturnType<StoryResourcesService['prepareToolset']>>,
  ) {
    return {
      composition: toolset.capabilityComposition,
      routing: toolset.capabilityRouting,
      requiredSkillBodies: toolset.requiredSkillBodies,
      projectStyleOverrides: toolset.projectStyleOverrides,
      usedSkillResources: toolset.usedSkillResources,
      creativeResources: {
        recommendedIdeas: toolset.recommendedIdeas,
        recommendedMotifs: toolset.recommendedMotifs,
        resourcePolicy: toolset.resourcePolicy,
      },
      researchPolicy: {
        when: 'After current canon and project creative resources are mined, use bounded public web research when the outline still lacks lived-in mechanisms and the author has not prohibited external research.',
        scope:
          'Research real-world mechanisms such as institutions, livelihood, craft, trade, logistics, frontier life, migration, local belief, household economy, disaster response, or reconstruction; transform them into world-native causes and choices.',
        authority:
          'External research is advisory only. It never overrides NovelOS owners or becomes canon without normal proposal/review.',
      },
      warnings: toolset.warnings,
      rule: 'Apply outline engineering to structure first. For substantial L2-LN expansion, mine creativeResources before inventing and do not merely subdivide canon milestones. Compose Vietnamese native prose as an inline REWRITE capability for the author-facing outline after structure is sound; keep technical metadata separate and avoid unnecessary English planning jargon. External research may enrich mechanisms but never replaces Cloud canon or review.',
    };
  }

export function path(input: OperationInput, name: string): string {
    const value = input.pathParams?.[name]?.trim();
    if (!value) {
      throw new BadRequestException({
        code: 'MCP_OPERATION_PATH_INVALID',
        message: `Missing path parameter: ${name}`,
        details: {},
      });
    }
    return value;
  }

export function uuidPath(input: OperationInput, name: string): string {
    const value = path(input, name);
    if (!isUUID(value, '4')) {
      throw new BadRequestException({
        code: 'MCP_OPERATION_PATH_INVALID',
        message: `Path parameter ${name} must be a UUID`,
        details: {},
      });
    }
    return value;
  }

export function queryString(
    query: Record<string, string | number | boolean>,
    name: string,
  ): string | undefined {
    const value = query[name];
    return typeof value === 'string' && value.trim() ? value : undefined;
  }

export function queryInteger(
    query: Record<string, string | number | boolean>,
    name: string,
  ): number | undefined {
    const raw = query[name];
    if (raw === undefined) return undefined;
    const value =
      typeof raw === 'number' ? raw : Number.parseInt(String(raw), 10);
    return Number.isFinite(value) ? value : undefined;
  }