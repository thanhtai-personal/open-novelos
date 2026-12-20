import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

export type ProjectRow = {
  id: string;
  sync_id: string;
  owner_user_id: string | null;
  owner_display_name?: string | null;
  owner_email?: string | null;
  slug: string;
  name: string;
  status: string;
  active_knowledge_version: number;
  sync_revision: number;
  created_at: string;
  updated_at: string;
};

export type WorkspaceAuthorRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  role: 'editor' | 'admin';
};

export type OwnerTransferRequestRow = {
  id: string;
  project_id: string;
  current_owner_user_id: string;
  requested_owner_user_id: string;
  requested_by_user_id: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  project_name?: string;
  project_slug?: string;
  requested_owner_display_name?: string | null;
  requested_owner_email?: string | null;
};

@Injectable()
export class WorkspaceProjectDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listActiveAuthors(): Promise<WorkspaceAuthorRow[]> {
    try {
      return await this.authRepository.listActiveAuthors();
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async findActiveAuthor(userId: string): Promise<WorkspaceAuthorRow | null> {
    try {
      return await this.authRepository.findActiveAuthor(userId);
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async listAccessible(
    ownerUserId: string,
    canAccessAll: boolean,
  ): Promise<ProjectRow[]> {
    try {
      return await this.authRepository.listWorkspaceProjects(
        ownerUserId,
        canAccessAll,
      );
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async createOwned(input: {
    ownerUserId: string;
    name: string;
    slug: string;
    syncId?: string;
  }): Promise<ProjectRow> {
    try {
      return await this.authRepository.createWorkspaceProject(input);
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async resolveAccessible(
    ownerUserId: string,
    projectRef: string,
    canAccessAll: boolean,
  ): Promise<ProjectRow> {
    try {
      const rows = await this.authRepository.findWorkspaceProjectsByRef({
        projectRef,
        ...(canAccessAll ? {} : { ownerUserId }),
      });
      if (rows.length === 0) {
        throw new NotFoundException({
          code: 'CLOUD_WORKSPACE_NOT_FOUND',
          message: canAccessAll
            ? 'Cloud workspace was not found'
            : 'Cloud workspace was not found for this user',
        });
      }
      if (rows.length > 1) {
        throw new ConflictException({
          code: 'AMBIGUOUS_WORKSPACE_REF',
          message:
            'Workspace slug is not unique across owners; use project id or sync id',
        });
      }
      return rows[0];
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      )
        throw error;
      throw workspaceSyncDatabaseError(error);
    }
  }

  async claimLegacy(
    ownerUserId: string,
    projectRef: string,
  ): Promise<ProjectRow> {
    try {
      const row = await this.authRepository.claimLegacyWorkspaceProject(
        ownerUserId,
        projectRef,
      );
      if (!row) {
        throw new NotFoundException({
          code: 'LEGACY_WORKSPACE_NOT_FOUND',
          message: 'Ownerless legacy workspace was not found',
        });
      }
      return row;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw workspaceSyncDatabaseError(error);
    }
  }

  async createOwnerTransferRequest(input: {
    projectId: string;
    currentOwnerUserId: string;
    requestedOwnerUserId: string;
    requestedByUserId: string;
  }): Promise<void> {
    try {
      await this.authRepository.createWorkspaceOwnerTransferRequest(input);
      return;
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async listOwnerTransferRequests(
    scope: { currentOwnerUserId?: string; pendingOnly?: boolean } = {},
  ): Promise<OwnerTransferRequestRow[]> {
    try {
      return await this.authRepository.listWorkspaceOwnerTransferRequests(
        scope,
      );
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
    }
  }

  async decideOwnerTransferRequest(
    requestId: string,
    currentOwnerUserId: string,
    decision: 'APPROVE' | 'REJECT',
  ): Promise<void> {
    try {
      await this.authRepository.decideWorkspaceOwnerTransferRequest(
        requestId,
        currentOwnerUserId,
        decision,
      );
      return;
    } catch (error) {
      throw workspaceSyncDatabaseError(error);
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
      throw workspaceSyncDatabaseError(error);
    }
  }
}
