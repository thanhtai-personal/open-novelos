import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';
import type {
  AuthorMcpHandler,
  DtoConstructor,
  OperationInput,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import { uuidPath } from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import { createReadHandlers } from '@server/root/modules/author-mcp/author-mcp-read.handlers';
import { createWriteHandlers } from '@server/root/modules/author-mcp/author-mcp-write.handlers';
import { createSkillHandlers } from '@server/root/modules/author-mcp/author-mcp-skill.handlers';
import { createResourceHandlers } from '@server/root/modules/author-mcp/author-mcp-resource.handlers';
import { createProtectedHandlers } from '@server/root/modules/author-mcp/author-mcp-protected.handlers';
import { GptTaskDispatcherService } from '@server/root/modules/story-workflow/gpt-task-dispatcher.service';
import type { AuthorAutomationPrincipal } from '@server/root/modules/story-workflow/author-automation-principal';
import { StoryChaptersReadService } from '@server/root/modules/story-workflow/story-chapters-read.service';
import { StoryChapterImportService } from '@server/root/modules/story-workflow/story-chapter-import.service';
import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { ProjectSkillsService } from '@server/root/modules/story-workflow/project-skills.service';
import { StoryProposalsService } from '@server/root/modules/story-workflow/story-proposals.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { GithubSyncService } from '@server/root/modules/github-sync/github-sync.service';
import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import type { AuthorMcpHandlerContext } from '@server/root/modules/author-mcp/author-mcp-operation.types';
import {
  AuthorMcpSessionPermissionDataAccess,
  hashChatSessionId,
} from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { StoryTrashDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-trash.data-access';
import {
  StorySkillRoutingService,
  type SkillRoutingMetadata,
} from '@server/root/modules/story-workflow/story-skill-routing.service';
import { buildCreativeWorkflowContract } from '@server/root/modules/story-workflow/creative-workflow-contract';
import { evaluateProtectedInternalsRequest } from '@server/root/modules/story-workflow/ai-protected-internals.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { prepareChecklist } from '@server/root/modules/author-mcp/author-mcp-guide';
import {
  authorConfirmationRequired,
  chapterRuleIssue,
  outlineRuleIssues,
  RULE_WAIVER_PERMISSION,
  skillReadRuleIssue,
  type CreativeStep,
  type RuleWaiverStatus,
} from '@server/root/modules/author-mcp/author-mcp-rule-waiver';

type ValidationIssue = { path: string; message: string };

@Injectable()
export class AuthorMcpOperationService {
  private readonly handlers: Record<AuthorMcpOperation, AuthorMcpHandler>;

  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly context: StoryContextService,
    private readonly chapters: StoryChaptersReadService,
    private readonly proposals: StoryProposalsService,
    private readonly worldState: StoryWorldStateService,
    private readonly resources: StoryResourcesService,
    private readonly projectSkills: ProjectSkillsService,
    private readonly styleData: StoryResourcesDataAccess,
    private readonly dispatcher: GptTaskDispatcherService,
    private readonly githubSync: GithubSyncService,
    private readonly sessionPermissions: AuthorMcpSessionPermissionDataAccess,
    private readonly reviews: StoryReviewsService,
    private readonly trash: StoryTrashDataAccess,
    private readonly skillRouting: StorySkillRoutingService,
    private readonly chapterImport: StoryChapterImportService,
    private readonly storyGraphProjection: StoryGraphProjectionDataAccess,
    private readonly workspaces: WorkspaceSyncService,
  ) {
    this.handlers = {
      reconcileStoryGraph: async ({
        user,
        input,
        projectId,
      }: AuthorMcpHandlerContext) => {
        const session = input.session;
        if (!session?.oauthClientId || !session.chatSessionId) {
          throw new BadRequestException({
            code: 'MCP_CHAT_SESSION_REQUIRED',
            message:
              'Story Graph reconciliation requires a ChatGPT conversation session.',
            details: {},
          });
        }
        const permissionStatus = await this.sessionPermissions.status({
          projectId,
          userId: user.id,
          oauthClientId: session.oauthClientId,
          chatSessionId: session.chatSessionId,
        });
        if (
          !permissionStatus.permissions?.some(
            (row) => row.permission === 'story.graph.reconcile',
          )
        ) {
          throw new BadRequestException({
            code: 'STORY_GRAPH_RECONCILE_PERMISSION_REQUIRED',
            message:
              'Request story.graph.reconcile before rebuilding the ACTIVE Story Graph.',
            details: { permission: 'story.graph.reconcile' },
          });
        }
        return this.storyGraphProjection.reconcileActiveFromCloud(
          projectId,
          user.id,
        );
      },
      completeStoryGraphLinks: async ({
        user,
        projectId,
        payload,
      }: AuthorMcpHandlerContext) => {
        if (
          payload.dryRun !== undefined &&
          typeof payload.dryRun !== 'boolean'
        ) {
          throw new BadRequestException('STORY_GRAPH_DRY_RUN_MUST_BE_BOOLEAN');
        }
        const dryRun = payload.dryRun === true;
        const completed = await this.storyGraphProjection.completeExistingLinks(
          projectId,
          user.id,
          dryRun,
        );
        const active = await this.storyGraphProjection.readActive(projectId);
        if (!active || active.snapshot.id !== completed.snapshotId) {
          throw new ConflictException('STORY_GRAPH_ACTIVE_SNAPSHOT_CHANGED');
        }
        const observed = new Set(
          active.edges.map((edge) =>
            JSON.stringify([edge.from_node_id, edge.to_node_id, edge.kind]),
          ),
        );
        const verifiedCount = completed.sample.filter((edge) =>
          observed.has(JSON.stringify([edge.from, edge.to, edge.relation])),
        ).length;
        if (!dryRun && verifiedCount !== completed.sample.length) {
          throw new ConflictException(
            'STORY_GRAPH_LINK_COMPLETION_NOT_VERIFIED',
          );
        }
        return {
          ...completed,
          verifiedSampleCount: verifiedCount,
          graphNodeCount: active.nodes.length,
          graphLinkCount: active.edges.length,
        };
      },
      ...createReadHandlers({
        context: this.context,
        chapters: this.chapters,
        resources: this.resources,
      }),
      ...createWriteHandlers({
        chapterImport: this.chapterImport,
        proposals: this.proposals,
        worldState: this.worldState,
        workspaces: this.workspaces,
      }),
      ...createSkillHandlers({
        resources: this.resources,
        projectSkills: this.projectSkills,
        skillRouting: this.skillRouting,
      }),
      listProjectStyles: async ({
        projectId,
        payload,
      }: AuthorMcpHandlerContext) =>
        this.resources.listProjectStyles(projectId, payload),
      getProjectStyle: async ({ projectId, input }: AuthorMcpHandlerContext) =>
        this.resources.getStyle(projectId, uuidPath(input, 'styleId')),
      selectProjectStyle: async ({
        projectId,
        input,
      }: AuthorMcpHandlerContext) =>
        this.resources.selectProjectStyle(
          projectId,
          uuidPath(input, 'styleId'),
        ),
      proposeProjectStyleUpdate: async ({
        user,
        projectId,
        input,
        payload,
      }: AuthorMcpHandlerContext) => {
        const styleId = uuidPath(input, 'styleId');
        if (
          typeof payload.name !== 'string' ||
          typeof payload.summary !== 'string' ||
          typeof payload.instructionMd !== 'string' ||
          !Array.isArray(payload.tags) ||
          !payload.tags.every((tag) => typeof tag === 'string')
        ) {
          throw new BadRequestException(
            'Style Profile proposal fields are invalid',
          );
        }
        return this.resources.proposeProjectStyleUpdate(
          projectId,
          styleId,
          user.id,
          {
            name: payload.name,
            summary: payload.summary,
            instructionMd: payload.instructionMd,
            tags: payload.tags,
          },
        );
      },
      ...createResourceHandlers({
        dispatcher: this.dispatcher,
        resources: this.resources,
        styleData: this.styleData,
      }),
      ...createProtectedHandlers({
        githubSync: this.githubSync,
        sessionPermissions: this.sessionPermissions,
        reviews: this.reviews,
        trash: this.trash,
      }),
    } satisfies Record<AuthorMcpOperation, AuthorMcpHandler>;
  }

  async run(user: AuthUser, input: OperationInput): Promise<unknown> {
    if (!isChapterRuleOperation(input)) return this.runOnce(user, input);
    // Waivable chapter rules: with a live session waiver, retry once per
    // missing step as an author-directed RAW (skipped steps stay recorded and
    // the RAW needs the author's own approval). Otherwise ask the author.
    let current = input;
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.runOnce(user, current);
      } catch (error) {
        const issue = chapterRuleIssue(error);
        if (!issue?.skippedStep || attempt >= 4) throw error;
        const waiver = await this.ruleWaiverStatus(user, current);
        if (!waiver.active) throw authorConfirmationRequired([issue], waiver);
        const next = withSkippedStep(current, issue.skippedStep);
        if (!next) throw error;
        current = next;
      }
    }
  }

  async ruleWaiverStatus(
    user: AuthUser,
    input: Pick<OperationInput, 'projectId' | 'session'>,
  ): Promise<RuleWaiverStatus> {
    if (!input.session?.oauthClientId || !input.session.chatSessionId)
      return { available: false, active: false };
    const project = await this.projects.resolveForUser(
      user.id,
      input.projectId,
      false,
    );
    const status = (await this.sessionPermissions.status({
      projectId: project.id,
      userId: user.id,
      oauthClientId: input.session.oauthClientId,
      chatSessionId: input.session.chatSessionId,
    })) as { permissions?: Array<{ permission: string; expiresAt: string }> };
    const grant = status.permissions?.find(
      (row) => row.permission === RULE_WAIVER_PERMISSION,
    );
    return grant
      ? { available: true, active: true, expiresAt: grant.expiresAt }
      : { available: true, active: false };
  }

  private async runOnce(
    user: AuthUser,
    input: OperationInput,
  ): Promise<unknown> {
    const protectedInternals = evaluateProtectedInternalsRequest({
      operation: input.operation,
      query: input.query,
      payload: input.payload,
    });
    if (protectedInternals.blocked) {
      throw storyError(
        protectedInternals.code,
        'NovelOS can perform the authorized task, but cannot disclose or reconstruct protected workflow or implementation details.',
      );
    }
    const project = await this.projects.resolveForUser(
      user.id,
      input.projectId,
      false,
    );
    const projectId = project.id;
    const payload = input.payload ?? {};
    const query = input.query ?? {};
    // Resolve mandatory craft routing before a chapter mutation. A missing skill
    // must never turn a successfully saved RAW into a failed MCP response.
    const routingPayload =
      input.operation === 'createRevision'
        ? {
            ...payload,
            targetDocumentType: await this.proposals.revisionTargetDocumentType(
              projectId,
              typeof payload.targetDocumentId === 'string'
                ? payload.targetDocumentId
                : '',
            ),
          }
        : payload;
    const preflightRouting =
      input.operation === 'createChapterDraft' ||
      input.operation === 'createRevision'
        ? ((await this.skillRouting.attachOperationRouting({
            projectId,
            ownerUserId: project.owner_user_id,
            operation: input.operation,
            payload: routingPayload,
            response: {},
          })) as Record<string, unknown>)
        : null;
    // Routed skills must be read before saving (A16) unless the author skipped
    // SKILLS for this chapter or waived NovelOS rules for the session.
    const skillsSkipped = authorSkippedStep(payload, 'SKILLS');
    const routedSkills = (preflightRouting?.skillRouting ??
      []) as SkillRoutingMetadata[];
    if (
      preflightRouting &&
      !skillsSkipped &&
      !input.session &&
      routedSkills.length
    ) {
      throw authorConfirmationRequired([skillReadRuleIssue(null)], {
        available: false,
        active: false,
      });
    }
    if (preflightRouting && input.session) {
      try {
        await this.skillRouting.assertSkillsRead(
          {
            projectId,
            userId: user.id,
            oauthClientId: input.session.oauthClientId,
            chatSessionHash: hashChatSessionId(input.session.chatSessionId),
          },
          (preflightRouting.skillRouting ?? []) as SkillRoutingMetadata[],
        );
      } catch (error) {
        const payload =
          error instanceof HttpException ? error.getResponse() : null;
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('code' in payload) ||
          payload.code !== 'STORY_SKILL_READ_REQUIRED'
        )
          throw error;
        if (!skillsSkipped) {
          const waiver = await this.ruleWaiverStatus(user, input);
          if (!waiver.active)
            throw authorConfirmationRequired(
              [
                skillReadRuleIssue(
                  'details' in payload ? payload.details : null,
                ),
              ],
              waiver,
            );
        }
        preflightRouting.warnings = [
          ...(Array.isArray(preflightRouting.warnings)
            ? (preflightRouting.warnings as unknown[])
            : []),
          {
            code: 'STORY_SKILL_NOT_READ',
            severity: 'WARNING',
            message: 'Read the routed skill when useful before continuing.',
            details: 'details' in payload ? payload.details : {},
          },
        ];
      }
    }
    const validateOperation = <T extends object>(
      type: DtoConstructor<T>,
      value: Record<string, unknown>,
      source: 'payload' | 'query' = 'payload',
    ) => this.validated(input.operation, type, value, source);
    const principal = this.principal(user, projectId);

    if (!Object.prototype.hasOwnProperty.call(this.handlers, input.operation)) {
      throw new BadRequestException({
        code: 'MCP_OPERATION_INVALID',
        message: `Unsupported MCP operation: ${input.operation}`,
        details: {},
      });
    }
    const ruleGate = async (warnings: unknown[]) => {
      const issues = outlineRuleIssues(warnings);
      if (!issues.length) return null;
      const waiver = await this.ruleWaiverStatus(user, input);
      if (!waiver.active) throw authorConfirmationRequired(issues, waiver);
      return {
        waivedRules: issues.map(({ ruleId, code }) => ({ ruleId, code })),
      };
    };
    const response: unknown = await this.handlers[input.operation]({
      user,
      input,
      projectId,
      payload,
      query,
      principal,
      validateOperation,
      ruleGate,
    });
    if (
      preflightRouting &&
      response &&
      typeof response === 'object' &&
      !Array.isArray(response)
    ) {
      const responseObject = response as Record<string, unknown>;
      const responseWarnings = Array.isArray(responseObject.warnings)
        ? (responseObject.warnings as unknown[])
        : [];
      const routingWarnings = Array.isArray(preflightRouting.warnings)
        ? (preflightRouting.warnings as unknown[])
        : [];
      return {
        ...responseObject,
        ...preflightRouting,
        warnings: [...responseWarnings, ...routingWarnings],
      };
    }
    const routed = await this.skillRouting.attachOperationRouting({
      projectId,
      ownerUserId: project.owner_user_id,
      operation: input.operation,
      payload,
      response,
    });
    if (
      (input.operation === 'prepareStoryContext' ||
        input.operation === 'prepareOutlineContext') &&
      routed &&
      typeof routed === 'object' &&
      !Array.isArray(routed)
    ) {
      // Tells the AI whether skipping a rule still needs the author's consent.
      const ruleWaiver = await this.ruleWaiverStatus(user, input);
      return {
        ...routed,
        workflowContract: buildCreativeWorkflowContract(
          payload,
          routed as Record<string, unknown>,
        ),
        ruleWaiver,
        checklist: prepareChecklist(
          input.operation,
          payload,
          routed as Record<string, unknown>,
          ruleWaiver,
        ),
      };
    }
    return routed;
  }

  private principal(
    user: AuthUser,
    projectId: string,
  ): AuthorAutomationPrincipal {
    return {
      // OAuth author acts as the project owner; this is not a GPT API credential.
      credentialId: null,
      projectId,
      userId: user.id,
      allowProjectSkillWrite: true,
    };
  }

  private async validated<T extends object>(
    operation: AuthorMcpOperation,
    type: DtoConstructor<T>,
    value: Record<string, unknown>,
    source: 'payload' | 'query',
  ): Promise<T> {
    const dto = plainToInstance(type, value);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (errors.length) {
      const issues = validationIssues(errors, source, value);
      // Name the failing fields in the message: some clients show only it.
      throw new BadRequestException({
        code: 'INVALID_OPERATION_PAYLOAD',
        message: `Input does not satisfy the ${operation} operation contract: ${issues
          .slice(0, 8)
          .map((issue) => `${issue.path} ${issue.message}`)
          .join('; ')}`,
        details: {
          operation,
          schemaRef: type.name,
          issues,
        },
      });
    }
    return dto;
  }
}

function validationIssues(
  errors: ValidationError[],
  source: 'payload' | 'query',
  input: Record<string, unknown>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const visit = (
    rows: ValidationError[],
    parentPath: string,
    propertyPath: string[],
  ) => {
    for (const error of rows) {
      const path = `${parentPath}.${error.property}`;
      const nextPropertyPath = [...propertyPath, error.property];
      let value: unknown = input;
      const missing = nextPropertyPath.some((property) => {
        if (!value || typeof value !== 'object' || Array.isArray(value))
          return true;
        if (!Object.prototype.hasOwnProperty.call(value, property)) return true;
        value = (value as Record<string, unknown>)[property];
        return false;
      });
      if (missing) {
        issues.push({ path, message: 'required' });
      } else {
        for (const message of Object.values(error.constraints ?? {})) {
          issues.push({ path, message });
        }
      }
      visit(error.children ?? [], path, nextPropertyPath);
    }
  };
  visit(errors, source, []);
  return issues.sort(
    (left, right) =>
      left.path.localeCompare(right.path) ||
      left.message.localeCompare(right.message),
  );
}

function isChapterRuleOperation(input: OperationInput): boolean {
  if (input.operation === 'createChapterDraft') return true;
  if (input.operation !== 'createRevision') return false;
  const target = input.payload?.targetDocumentType;
  return typeof target !== 'string' || !target.includes('OUTLINE');
}

function authorSkippedStep(
  payload: Record<string, unknown>,
  step: CreativeStep,
): boolean {
  const direction = payload.authorDirection;
  if (!direction || typeof direction !== 'object') return false;
  const skipped = (direction as Record<string, unknown>).skippedSteps;
  return Array.isArray(skipped) && skipped.includes(step);
}

const SESSION_WAIVER_INSTRUCTION =
  'Author granted a NovelOS session rule waiver (workflow.rule_waiver); the skipped checks are recorded on this RAW.';

function withSkippedStep(
  input: OperationInput,
  step: CreativeStep,
): OperationInput | null {
  const payload = input.payload ?? {};
  if (authorSkippedStep(payload, step)) return null;
  const current =
    payload.authorDirection && typeof payload.authorDirection === 'object'
      ? (payload.authorDirection as Record<string, unknown>)
      : {};
  const skippedSteps = Array.isArray(current.skippedSteps)
    ? (current.skippedSteps as string[])
    : [];
  const instruction =
    typeof current.authorInstruction === 'string' && current.authorInstruction
      ? `${current.authorInstruction} ${SESSION_WAIVER_INSTRUCTION}`
      : SESSION_WAIVER_INSTRUCTION;
  return {
    ...input,
    payload: {
      ...payload,
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: instruction.slice(0, 1000),
        skippedSteps: [...skippedSteps, step],
      },
    },
  };
}
