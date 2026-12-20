import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

export type StoryProjectRow = {
  id: string;
  slug: string;
  name: string;
  owner_user_id: string | null;
  active_knowledge_version: number;
};

export type StoryGptReadReceiptRow = {
  action: string;
  story_target_type: string | null;
  story_target_id: string | null;
  payload_json: Record<string, unknown> | null;
  created_at: string;
};

@Injectable()
export class StoryProjectDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async resolve(projectRef: string): Promise<StoryProjectRow> {
    try {
      const rows = await this.authRepository.findWorkspaceProjectsByRef({
        projectRef,
        ownerlessSlugOnly: true,
        includeSyncId: false,
      });
      if (rows.length === 0) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Story project was not found',
          details: { projectRef },
        });
      }
      if (rows.length > 1) {
        throw new ConflictException({
          code: 'AMBIGUOUS_PROJECT_REF',
          message:
            'Story project slug is not unique across owners; use project id',
        });
      }
      return rows[0];
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      )
        throw error;
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async resolveForUser(
    userId: string,
    projectRef: string,
    canAccessAll: boolean,
  ): Promise<StoryProjectRow> {
    try {
      const rows = await this.authRepository.findWorkspaceProjectsByRef({
        projectRef,
        ...(canAccessAll ? {} : { ownerUserId: userId }),
        includeSyncId: false,
      });
      if (rows.length === 0) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Story project was not found',
          details: { projectRef },
        });
      }
      if (rows.length > 1) {
        throw new ConflictException({
          code: 'AMBIGUOUS_PROJECT_REF',
          message:
            'Story project slug is not unique across owners; use project id',
        });
      }
      return rows[0];
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      )
        throw error;
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async claimIdempotency(
    projectId: string,
    key: string,
    operation: string,
  ): Promise<{ claimed: boolean; response: unknown }> {
    try {
      return await this.authRepository.claimProjectIdempotency(
        projectId,
        key,
        operation,
      );
    } catch (error) {
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async completeIdempotency(
    projectId: string,
    key: string,
    response: unknown,
  ): Promise<void> {
    try {
      await this.authRepository.completeProjectIdempotency(
        projectId,
        key,
        response,
        new Date().toISOString(),
      );
      return;
    } catch (error) {
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async releaseIdempotency(projectId: string, key: string): Promise<void> {
    try {
      await this.authRepository.releaseProjectIdempotency(projectId, key);
      return;
    } catch (error) {
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async issueKnowledgeVersion(
    projectId: string,
    reason: string,
  ): Promise<number> {
    try {
      return await this.authRepository.issueStoryKnowledgeVersion(
        projectId,
        reason,
      );
    } catch (error) {
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async listGptReadReceipts(
    projectId: string,
    session: { chatSessionHash: string; oauthClientId: string },
  ): Promise<StoryGptReadReceiptRow[]> {
    try {
      return await this.authRepository.listStoryGptReadReceipts(
        projectId,
        session.chatSessionHash,
        session.oauthClientId,
      );
    } catch (error) {
      throw mapStoryDatabaseError(error);
    }
  }

  async auditGpt(
    projectId: string,
    action: string,
    targetType: string,
    targetId: string | null,
    payload: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.authRepository.recordAuditLog(
        null,
        action,
        'story_gpt',
        null,
        payload,
        {
          projectId,
          actorType: 'GPT',
          actorExternalId: 'ltthiendao',
          storyTargetType: targetType,
          storyTargetId: targetId,
          payloadJson: payload,
        },
      );
    } catch (error) {
      throw mapStoryDatabaseError(error);
    }
    return;
  }
}
