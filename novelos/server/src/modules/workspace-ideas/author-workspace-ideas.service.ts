import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AdminWorkspaceIdeaQueryDto } from '@server/root/modules/admin/dto/admin-workspace-idea-query.dto';
import type { UpsertAdminWorkspaceIdeaDto } from '@server/root/modules/admin/dto/upsert-admin-workspace-idea.dto';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';

@Injectable()
export class AuthorWorkspaceIdeasService {
  constructor(
    private readonly auth: AuthService,
    private readonly ideas: AdminWorkspaceIdeasDataAccess,
  ) {}

  async list(request: Request, query: AdminWorkspaceIdeaQueryDto) {
    const author = await this.auth.requireAuthor(request);
    return this.ideas.listOwned(author.id, {
      status: query.status,
      type: query.type,
      includeArchive: query.includeArchive === 'true',
    });
  }

  async create(request: Request, dto: UpsertAdminWorkspaceIdeaDto) {
    const author = await this.auth.requireAuthor(request);
    const input = { ...dto };
    delete input.createdProjectId;
    return this.ideas.createOwned(input, author.id);
  }

  async update(request: Request, id: string, dto: UpsertAdminWorkspaceIdeaDto) {
    const author = await this.auth.requireAuthor(request);
    const input = { ...dto };
    delete input.createdProjectId;
    return this.ideas.updateOwned(id, input, author.id);
  }

  async archive(request: Request, id: string) {
    const author = await this.auth.requireAuthor(request);
    return this.ideas.archiveOwned(id, author.id);
  }

  async createProjectFromIdea(request: Request, id: string) {
    const author = await this.auth.requireAuthor(request);
    return { id: await this.ideas.createProjectOwned(id, author.id) };
  }
}
