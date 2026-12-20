import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AssignWorkspaceOwnerDto } from '@server/root/modules/workspace-sync/dto/assign-workspace-owner.dto';
import type { DecideWorkspaceOwnerTransferDto } from '@server/root/modules/workspace-sync/dto/decide-workspace-owner-transfer.dto';
import type { RequestWorkspaceOwnerTransferDto } from '@server/root/modules/workspace-sync/dto/request-workspace-owner-transfer.dto';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import { workspaceProjectMapper } from '@server/root/modules/workspace-sync/mappers/WorkspaceProject.mapper';

@Injectable()
export class WorkspaceOwnershipService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
  ) {}

  async listAssignableAuthors(request: Request) {
    await this.auth.requireAdmin(request);
    const authors = await this.projects.listActiveAuthors();
    return authors.map((author) => ({
      id: author.id,
      email: author.email,
      displayName: author.display_name,
      role: author.role,
    }));
  }

  async assignLegacyOwner(
    request: Request,
    projectRef: string,
    dto: AssignWorkspaceOwnerDto,
  ) {
    await this.auth.requireAdmin(request);
    const owner = await this.projects.findActiveAuthor(dto.ownerUserId);
    if (!owner) {
      throw new BadRequestException({
        code: 'WORKSPACE_OWNER_MUST_BE_AUTHOR',
        message: 'Workspace owner must have the editor or admin role',
      });
    }
    return workspaceProjectMapper.map(
      await this.projects.claimLegacy(owner.id, projectRef),
    );
  }

  async requestOwnerTransfer(
    request: Request,
    projectRef: string,
    dto: RequestWorkspaceOwnerTransferDto,
  ) {
    const admin = await this.auth.requireAdmin(request);
    const project = await this.projects.resolveAccessible(
      admin.id,
      projectRef,
      true,
    );
    if (!project.owner_user_id) {
      throw new BadRequestException({
        code: 'OWNERLESS_PROJECT_USE_ASSIGNMENT',
        message: 'An ownerless project must be assigned instead of transferred',
      });
    }
    if (project.owner_user_id === dto.requestedOwnerUserId) {
      throw new BadRequestException({
        code: 'WORKSPACE_OWNER_UNCHANGED',
        message: 'The selected author is already this project owner',
      });
    }
    const nextOwner = await this.projects.findActiveAuthor(
      dto.requestedOwnerUserId,
    );
    if (!nextOwner) {
      throw new BadRequestException({
        code: 'WORKSPACE_OWNER_MUST_BE_AUTHOR',
        message: 'The proposed owner must be an active editor or admin',
      });
    }
    await this.projects.createOwnerTransferRequest({
      projectId: project.id,
      currentOwnerUserId: project.owner_user_id,
      requestedOwnerUserId: nextOwner.id,
      requestedByUserId: admin.id,
    });
    return { status: 'PENDING', projectId: project.id };
  }

  async listOwnerTransferRequests(request: Request) {
    const author = await this.auth.requireAuthor(request);
    const requests = await this.projects.listOwnerTransferRequests({
      currentOwnerUserId: author.id,
      pendingOnly: true,
    });
    return requests.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      projectName: row.project_name ?? row.project_slug ?? row.project_id,
      projectSlug: row.project_slug ?? '',
      currentOwnerUserId: row.current_owner_user_id,
      requestedOwnerUserId: row.requested_owner_user_id,
      requestedOwnerDisplayName: row.requested_owner_display_name,
      requestedOwnerEmail: row.requested_owner_email,
      status: row.status,
      createdAt: row.created_at,
    }));
  }

  async listAdminOwnerTransferRequests(request: Request) {
    await this.auth.requireAdmin(request);
    const requests = await this.projects.listOwnerTransferRequests({
      pendingOnly: true,
    });
    return requests.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      projectName: row.project_name ?? row.project_slug ?? row.project_id,
      projectSlug: row.project_slug ?? '',
      currentOwnerUserId: row.current_owner_user_id,
      requestedOwnerUserId: row.requested_owner_user_id,
      requestedOwnerDisplayName: row.requested_owner_display_name,
      requestedOwnerEmail: row.requested_owner_email,
      status: row.status,
      createdAt: row.created_at,
    }));
  }

  async decideOwnerTransfer(
    request: Request,
    requestId: string,
    dto: DecideWorkspaceOwnerTransferDto,
  ) {
    const author = await this.auth.requireAuthor(request);
    await this.projects.decideOwnerTransferRequest(
      requestId,
      author.id,
      dto.decision,
    );
    return {
      id: requestId,
      status: dto.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    };
  }
}
