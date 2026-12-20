import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { GithubSyncService } from '@server/root/modules/github-sync/github-sync.service';
import {
  AuthorMcpSessionPermissionDataAccess,
  hashChatSessionId,
} from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { StoryTrashDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-trash.data-access';
import { RejectReviewDto } from '@server/root/modules/story-workflow/dto/reject-review.dto';
import { SoftDeleteStoryRecordDto } from '@server/root/modules/story-workflow/dto/soft-delete-story-record.dto';
import { requiredUuid } from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import type {
  AuthorMcpHandlerContext,
  AuthorMcpHandler,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

// Session grants requested through grant_author_action_permission. Approval has
// its own dedicated grant tool and is never part of this list.
const ACTION_PERMISSIONS = [
  'review.reject',
  'story.soft_delete',
  'story.graph.reconcile',
  'workflow.rule_waiver',
] as const;
type ActionPermission = (typeof ACTION_PERMISSIONS)[number];

export function createProtectedHandlers(deps: {
  githubSync: GithubSyncService;
  sessionPermissions: AuthorMcpSessionPermissionDataAccess;
  reviews: StoryReviewsService;
  trash: StoryTrashDataAccess;
}) {
  return {
    githubSync: async ({
      user,
      projectId,
      payload,
    }: AuthorMcpHandlerContext) => {
      const action = typeof payload.action === 'string' ? payload.action : '';
      if (action === 'status') {
        return deps.githubSync.pluginStatus(user, projectId);
      }
      if (
        action === 'prepare' &&
        (payload.direction === 'CLOUD_TO_GITHUB' ||
          payload.direction === 'GITHUB_TO_CLOUD')
      ) {
        return deps.githubSync.preparePluginHandoff(
          user,
          projectId,
          payload.direction,
        );
      }
      if (
        action === 'complete' &&
        typeof payload.handoffId === 'string' &&
        isUUID(payload.handoffId, '4') &&
        typeof payload.commitSha === 'string' &&
        (payload.files === undefined ||
          (payload.files !== null &&
            typeof payload.files === 'object' &&
            !Array.isArray(payload.files)))
      ) {
        return deps.githubSync.completePluginHandoff(user, projectId, {
          handoffId: payload.handoffId,
          commitSha: payload.commitSha,
          files: payload.files as Record<string, unknown> | undefined,
        });
      }
      throw new BadRequestException({
        code: 'MCP_GITHUB_SYNC_ACTION_INVALID',
        message:
          'githubSync payload must use action=status, action=prepare with a valid direction, or action=complete with handoffId/commitSha',
        details: {},
      });
    },
    workflowPermission: async ({
      user,
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const action = typeof payload.action === 'string' ? payload.action : '';
      if (action === 'listPendingReviews') {
        return deps.reviews.listPendingForMcp(projectId);
      }
      if (action === 'getPendingReview') {
        return deps.reviews.getPendingForMcp(
          projectId,
          requiredUuid(payload.reviewId, 'reviewId'),
        );
      }
      const session = input.session;
      if (!session?.oauthClientId || !session.chatSessionId) {
        throw new BadRequestException({
          code: 'MCP_CHAT_SESSION_REQUIRED',
          message:
            'Approval permission is available only inside a ChatGPT conversation session.',
          details: {},
        });
      }
      const permission = {
        projectId,
        userId: user.id,
        oauthClientId: session.oauthClientId,
        chatSessionId: session.chatSessionId,
      };
      if (action === 'getPermissionStatus') {
        return deps.sessionPermissions.status(permission);
      }
      if (action === 'requestApproval') {
        if (payload.permission !== 'review.approve') {
          throw new BadRequestException({
            code: 'MCP_APPROVAL_PERMISSION_REQUIRED',
            message:
              'Set permission to review.approve before requesting document approval access.',
            details: { permission: 'review.approve' },
          });
        }
        if (!input.approvalGrantConfirmed) {
          throw new BadRequestException({
            code: 'MCP_APPROVAL_CONFIRMATION_REQUIRED',
            message:
              'Request approval permission only through the dedicated confirmation-gated NovelOS MCP tool.',
            details: {},
          });
        }
        return deps.sessionPermissions.grantApproval(permission);
      }
      if (action === 'requestActionPermission') {
        if (
          !ACTION_PERMISSIONS.includes(payload.permission as ActionPermission)
        ) {
          throw new BadRequestException({
            code: 'MCP_ACTION_PERMISSION_INVALID',
            message: `Permission must be one of ${ACTION_PERMISSIONS.join(', ')}.`,
            details: {},
          });
        }
        if (!input.approvalGrantConfirmed) {
          throw new BadRequestException({
            code: 'MCP_ACTION_CONFIRMATION_REQUIRED',
            message:
              'Request this permission through the dedicated confirmation-gated NovelOS MCP tool.',
            details: {},
          });
        }
        return deps.sessionPermissions.grantAction({
          ...permission,
          permission: payload.permission as ActionPermission,
        });
      }
      if (action === 'revokeApproval') {
        return deps.sessionPermissions.revokeApproval(permission);
      }
      if (action === 'revokeActionPermission') {
        if (
          !ACTION_PERMISSIONS.includes(payload.permission as ActionPermission)
        ) {
          throw new BadRequestException({
            code: 'MCP_ACTION_PERMISSION_INVALID',
            message: `Permission must be one of ${ACTION_PERMISSIONS.join(', ')}.`,
            details: {},
          });
        }
        return deps.sessionPermissions.revokeAction({
          ...permission,
          permission: payload.permission as ActionPermission,
        });
      }
      if (action === 'approveReview') {
        const reviewId = requiredUuid(payload.reviewId, 'reviewId');
        const expectedBaseVersionId =
          payload.expectedBaseVersionId === null
            ? null
            : requiredUuid(
                payload.expectedBaseVersionId,
                'expectedBaseVersionId',
              );
        // Approval consumes the existing scoped grant. It must never mint or
        // renew permission as a side effect of deciding a specific review.
        return deps.reviews.approveFromMcpSession({
          ...permission,
          chatSessionHash: hashChatSessionId(session.chatSessionId),
          reviewId,
          expectedBaseVersionId,
        });
      }
      if (action === 'rejectReview') {
        const reviewId = requiredUuid(payload.reviewId, 'reviewId');
        const dto = await validateOperation(RejectReviewDto, payload);
        return deps.reviews.rejectFromMcpSession({
          ...permission,
          chatSessionHash: hashChatSessionId(session.chatSessionId),
          reviewId,
          reasonCode: dto.reasonCode,
          reasonText: dto.reasonText,
          reviewNote: dto.reviewNote,
        });
      }
      throw new BadRequestException({
        code: 'MCP_WORKFLOW_PERMISSION_ACTION_INVALID',
        message:
          'workflowPermission action must be listPendingReviews, getPendingReview, getPermissionStatus, approveReview, rejectReview, revokeApproval, or revokeActionPermission.',
        details: {},
      });
    },
    softDeleteStoryRecord: async ({
      user,
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const session = input.session;
      if (!session?.oauthClientId || !session.chatSessionId) {
        throw new BadRequestException({
          code: 'MCP_CHAT_SESSION_REQUIRED',
          message: 'Soft deletion requires a ChatGPT conversation session.',
          details: {},
        });
      }
      const dto = await validateOperation(SoftDeleteStoryRecordDto, payload);
      return (await deps.trash.softDeleteWithMcpSession({
        projectId,
        userId: user.id,
        oauthClientId: session.oauthClientId,
        chatSessionHash: hashChatSessionId(session.chatSessionId),
        targetType: dto.targetType,
        targetId: dto.targetId,
        reason: dto.reason,
      })) as unknown;
    },
  } satisfies Partial<Record<AuthorMcpOperation, AuthorMcpHandler>>;
}
