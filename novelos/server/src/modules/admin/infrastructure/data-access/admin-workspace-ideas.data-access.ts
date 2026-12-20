import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import {
  AuthRepository,
  type AuthWorkspaceIdeaValues,
} from '@server/root/modules/auth/auth.repository';
import {
  adminWorkspaceIdeasMapper,
  type AdminWorkspaceIdeaRow,
} from '@server/root/modules/admin/mappers/AdminWorkspaceIdeas.mapper';
import type { WorkspaceIdeaMutation } from '@server/root/modules/admin/admin-workspace-ideas.types';

@Injectable()
export class AdminWorkspaceIdeasDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async list(filters: {
    status?: string;
    type?: string;
    includeArchive: boolean;
  }) {
    return this.listRows(filters);
  }

  async listOwned(
    ownerId: string,
    filters: { status?: string; type?: string; includeArchive: boolean },
  ) {
    return this.listRows(filters, ownerId);
  }

  async createProjectOwned(id: string, ownerId: string): Promise<string> {
    try {
      return await this.authRepository.createProjectFromWorkspaceIdea(
        adminWorkspaceIdeasMapper.parseId(id),
        ownerId,
      );
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
  }

  async createProjectForIdea(id: string): Promise<string> {
    const numericId = adminWorkspaceIdeasMapper.parseId(id);
    let creatorId: string | null;
    try {
      creatorId =
        await this.authRepository.findActiveWorkspaceIdeaOwner(numericId);
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
    if (!creatorId) throw new NotFoundException('Workspace idea was not found');
    return this.createProjectOwned(id, creatorId);
  }

  private async listRows(
    filters: { status?: string; type?: string; includeArchive: boolean },
    ownerId?: string,
  ) {
    let rows;
    try {
      rows = await this.authRepository.listWorkspaceIdeas({
        ownerUserId: ownerId,
        status: filters.status,
        type: filters.type,
        includeArchive: filters.includeArchive,
      });
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
    return this.mapRows(rows);
  }

  async create(input: WorkspaceIdeaMutation, actorId: string) {
    return this.createRow(
      input,
      actorId,
      'Ý tưởng toàn cục không phải canon của bất kỳ project nào.',
    );
  }

  async createOwned(input: WorkspaceIdeaMutation, ownerId: string) {
    return this.createRow(
      input,
      ownerId,
      'Ý tưởng cá nhân chưa được gắn vào project và chưa phải canon.',
    );
  }

  private async createRow(
    input: WorkspaceIdeaMutation,
    actorId: string,
    defaultConstraints: string,
  ) {
    const title = String(input.title ?? '').trim();
    if (!title) throw new BadRequestException('TITLE_REQUIRED');
    let row;
    try {
      row = await this.authRepository.createWorkspaceIdea(
        {
          title,
          status: input.status ?? 'NEW',
          type: input.type ?? 'OTHER',
          scope: clean(input.scope, 'OPEN'),
          priority: input.priority ?? 'MEDIUM',
          origin: clean(input.origin, 'WORKSPACE'),
          tags: clean(input.tags),
          owner_links: clean(input.ownerLinks),
          summary: clean(input.summary),
          story_value: clean(input.storyValue),
          constraints: clean(input.constraints, defaultConstraints),
          notes: clean(input.notes),
          created_project_ref: clean(input.createdProjectId) || null,
        },
        actorId,
      );
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
    return (await this.mapRows([row]))[0];
  }

  async update(id: string, input: WorkspaceIdeaMutation, actorId: string) {
    return this.updateRow(id, input, actorId);
  }

  async updateOwned(id: string, input: WorkspaceIdeaMutation, ownerId: string) {
    return this.updateRow(id, input, ownerId, ownerId);
  }

  private async updateRow(
    id: string,
    input: WorkspaceIdeaMutation,
    actorId: string,
    ownerId?: string,
  ) {
    const numericId = adminWorkspaceIdeasMapper.parseId(id);
    const values: AuthWorkspaceIdeaValues = {};
    if (input.title !== undefined) values.title = input.title.trim();
    if (input.status !== undefined) values.status = input.status;
    if (input.type !== undefined) values.type = input.type;
    if (input.scope !== undefined) values.scope = input.scope.trim() || 'OPEN';
    if (input.priority !== undefined) values.priority = input.priority;
    if (input.origin !== undefined)
      values.origin = input.origin.trim() || 'WORKSPACE';
    if (input.tags !== undefined) values.tags = input.tags.trim();
    if (input.ownerLinks !== undefined)
      values.owner_links = input.ownerLinks.trim();
    if (input.summary !== undefined) values.summary = input.summary.trim();
    if (input.storyValue !== undefined)
      values.story_value = input.storyValue.trim();
    if (input.constraints !== undefined)
      values.constraints = input.constraints.trim();
    if (input.notes !== undefined) values.notes = input.notes.trim();
    if (input.createdProjectId !== undefined)
      values.created_project_ref = input.createdProjectId.trim() || null;

    let row;
    try {
      row = await this.authRepository.updateWorkspaceIdea(
        numericId,
        values,
        actorId,
        ownerId,
      );
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
    if (!row) throw new NotFoundException('Workspace idea was not found');
    return (await this.mapRows([row]))[0];
  }

  async archive(id: string, actorId: string) {
    return this.archiveRow(id, actorId);
  }

  async archiveOwned(id: string, ownerId: string) {
    return this.archiveRow(id, ownerId, ownerId);
  }

  private async archiveRow(id: string, actorId: string, ownerId?: string) {
    const numericId = adminWorkspaceIdeasMapper.parseId(id);
    let row;
    try {
      row = await this.authRepository.updateWorkspaceIdea(
        numericId,
        { is_archived: true },
        actorId,
        ownerId,
      );
    } catch (error) {
      throw mapSelfHostedIdeaError(error);
    }
    if (!row) throw new NotFoundException('Workspace idea was not found');
    return (await this.mapRows([row]))[0];
  }

  private async mapRows(rows: AdminWorkspaceIdeaRow[]) {
    const creatorIds = [...new Set(rows.map((row) => row.created_by_user_id))];
    const creators = new Map<
      string,
      { display_name: string | null; email: string | null }
    >();
    if (creatorIds.length) {
      let rows: Array<{
        id: string;
        display_name: string | null;
        email: string | null;
      }>;
      try {
        rows = await this.authRepository.listUserProfileSummaries(creatorIds);
      } catch {
        throw new ServiceUnavailableException(
          'Could not load workspace idea creators',
        );
      }
      for (const creator of rows) {
        creators.set(creator.id, creator);
      }
    }

    return rows.map((row) => {
      const creator = creators.get(row.created_by_user_id);
      return {
        ...adminWorkspaceIdeasMapper.map(row),
        createdByDisplayName: creator?.display_name ?? null,
        createdByEmail: creator?.email ?? null,
      };
    });
  }
}

function clean(value: string | undefined, fallback = '') {
  return String(value ?? '').trim() || fallback;
}

function mapSelfHostedIdeaError(error: unknown): Error {
  if (
    error instanceof BadRequestException ||
    error instanceof NotFoundException ||
    error instanceof ConflictException
  ) {
    return error;
  }
  const message = error instanceof Error ? error.message : '';
  if (message.includes('WORKSPACE_IDEA_NOT_FOUND'))
    return new NotFoundException('Workspace idea was not found');
  if (message.includes('WORKSPACE_IDEA_ALREADY_LINKED'))
    return new ConflictException('Idea already has a project');
  if (message.includes('WORKSPACE_IDEA_AUTHOR_INVALID'))
    return new BadRequestException('WORKSPACE_IDEA_AUTHOR_INVALID');
  if (message.includes('violates check constraint'))
    return new BadRequestException('INVALID_WORKSPACE_IDEA');
  return new ServiceUnavailableException('Workspace idea store is unavailable');
}
