import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import { WorkspaceRecordVersionsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

type VersionedRecordType = 'DOCUMENT' | 'ENTITY';

@Injectable()
export class WorkspaceRecordHistoryService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
    private readonly versions: WorkspaceRecordVersionsDataAccess,
    private readonly supabase: SupabaseService,
  ) {}

  async list(
    request: Request,
    projectRef: string,
    recordType: string,
    syncId: string,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const normalizedType = versionedRecordType(recordType);
    const history = await this.versions.history({
      projectId: project.id,
      recordType: normalizedType,
      syncId,
    });
    if (!history) throw new NotFoundException('Workspace record not found');

    return {
      recordType,
      syncId,
      cloudId: history.ownerId,
      activeVersionId: history.activeVersionId,
      branchVersionIds: history.branchVersionIds ?? null,
      versions: history.versions.map((version) => ({
        id: version.id,
        versionNumber: version.version_number,
        versionKind: version.version_kind,
        status: version.status,
        parentVersionId: version.base_version_id,
        createdAt: version.created_at,
        createdByType: version.created_by_type,
        createdById: version.created_by_id,
        changeSummary: version.change_summary,
        isActive: version.id === history.activeVersionId,
      })),
    };
  }

  async read(
    request: Request,
    projectRef: string,
    recordType: string,
    syncId: string,
    versionId: string,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const normalizedType = versionedRecordType(recordType);
    const content = await this.versions.version({
      projectId: project.id,
      recordType: normalizedType,
      syncId,
      versionId,
    });
    if (!content)
      throw new NotFoundException('Workspace record version not found');

    return {
      recordType,
      syncId,
      cloudId: content.ownerId,
      activeVersionId: content.activeVersionId,
      version: {
        id: content.version.id,
        versionNumber: content.version.version_number,
        versionKind: content.version.version_kind,
        status: content.version.status,
        parentVersionId: content.version.base_version_id,
        createdAt: content.version.created_at,
        createdByType: content.version.created_by_type,
        createdById: content.version.created_by_id,
        changeSummary: content.version.change_summary,
        isActive: content.version.id === content.activeVersionId,
        contentMd: content.version.content_md,
        contentJson: content.version.content_json,
      },
    };
  }

  async forkVersionAsWorking(
    request: Request,
    projectRef: string,
    recordType: string,
    syncId: string,
    versionId: string,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const normalizedType = versionedRecordType(recordType);

    const result = await this.supabase
      .createServiceRoleClient()
      .rpc(
        normalizedType === 'ENTITY'
          ? 'activate_story_entity_version_from_author'
          : 'activate_story_document_version_from_author',
        {
          p_project_id: project.id,
          p_author_id: user.id,
          p_sync_id: syncId,
          p_version_id: versionId,
        },
      );
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return result.data as Record<string, unknown>;
  }
}

function versionedRecordType(recordType: string): VersionedRecordType {
  if (recordType === 'DOCUMENT' || recordType === 'PROJECT_DATA')
    return 'DOCUMENT';
  if (recordType === 'ENTITY') return 'ENTITY';
  throw new BadRequestException(
    'Version history is available only for documents and entities',
  );
}
