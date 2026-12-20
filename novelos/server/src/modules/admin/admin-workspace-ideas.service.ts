import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AdminWorkspaceIdeaQueryDto } from '@server/root/modules/admin/dto/admin-workspace-idea-query.dto';
import type { UpsertAdminWorkspaceIdeaDto } from '@server/root/modules/admin/dto/upsert-admin-workspace-idea.dto';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';

@Injectable()
export class AdminWorkspaceIdeasService {
  constructor(
    private readonly auth: AuthService,
    private readonly ideas: AdminWorkspaceIdeasDataAccess,
  ) {}

  async list(request: Request, query: AdminWorkspaceIdeaQueryDto) {
    const actor = await this.requireAdmin(request);
    return this.ideas.listOwned(actor.id, {
      status: query.status,
      type: query.type,
      includeArchive: query.includeArchive === 'true',
    });
  }

  async create(request: Request, dto: UpsertAdminWorkspaceIdeaDto) {
    const actor = await this.requireAdmin(request);
    const input = { ...dto };
    delete input.createdProjectId;
    return this.ideas.createOwned(input, actor.id);
  }

  async update(request: Request, id: string, dto: UpsertAdminWorkspaceIdeaDto) {
    const actor = await this.requireAdmin(request);
    const input = { ...dto };
    delete input.createdProjectId;
    return this.ideas.updateOwned(id, input, actor.id);
  }

  async archive(request: Request, id: string) {
    const actor = await this.requireAdmin(request);
    return this.ideas.archiveOwned(id, actor.id);
  }

  async createProject(request: Request, id: string) {
    const actor = await this.requireAdmin(request);
    return { id: await this.ideas.createProjectOwned(id, actor.id) };
  }

  private async requireAdmin(request: Request) {
    const user = await this.auth.requireUser(request);
    if (user.role !== 'admin') throw new ForbiddenException('ADMIN_REQUIRED');
    return user;
  }
}
