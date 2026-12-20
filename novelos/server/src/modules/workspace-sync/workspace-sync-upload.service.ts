import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import type { FinalizeSyncRecordUploadDto } from '@server/root/modules/workspace-sync/dto/finalize-sync-record-upload.dto';
import type { UploadSyncRecordChunkDto } from '@server/root/modules/workspace-sync/dto/upload-sync-record-chunk.dto';
import { UpsertSyncRecordDto } from '@server/root/modules/workspace-sync/dto/upsert-sync-record.dto';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import { WorkspaceSyncUploadsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-sync-uploads.data-access';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { assembleSyncUpload } from '@server/root/modules/workspace-sync/workspace-sync-upload.util';

@Injectable()
export class WorkspaceSyncUploadService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
    private readonly uploads: WorkspaceSyncUploadsDataAccess,
    private readonly workspaceSync: WorkspaceSyncService,
  ) {}

  async uploadChunk(
    request: Request,
    projectRef: string,
    dto: UploadSyncRecordChunkDto,
  ) {
    const { projectId, userId } = await this.resolveAccess(request, projectRef);
    if (dto.chunkIndex === 0) await this.uploads.deleteExpired();
    await this.uploads.storeChunk({
      uploadId: dto.uploadId,
      projectId,
      ownerUserId: userId,
      recordSyncId: dto.syncId,
      chunkIndex: dto.chunkIndex,
      totalChunks: dto.totalChunks,
      payloadHash: dto.payloadHash,
      chunkBase64: dto.chunkBase64,
    });
    return {
      uploadId: dto.uploadId,
      received: dto.chunkIndex + 1,
      total: dto.totalChunks,
    };
  }

  async finalizeChunkUpload(
    request: Request,
    projectRef: string,
    dto: FinalizeSyncRecordUploadDto,
  ) {
    const { projectId, userId } = await this.resolveAccess(request, projectRef);
    const chunks = await this.uploads.listChunks({
      uploadId: dto.uploadId,
      projectId,
      ownerUserId: userId,
      recordSyncId: dto.syncId,
    });
    const serialized = assembleSyncUpload(chunks);
    await this.uploads.deleteUpload({
      uploadId: dto.uploadId,
      projectId,
      ownerUserId: userId,
      recordSyncId: dto.syncId,
    });
    const record = await this.parseUploadedRecord(serialized, dto.syncId);
    return this.workspaceSync.upsertResolved(userId, projectId, record);
  }

  private async resolveAccess(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return { projectId: project.id, userId: user.id };
  }

  private async parseUploadedRecord(
    serialized: string,
    expectedSyncId: string,
  ): Promise<UpsertSyncRecordDto> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(serialized);
    } catch {
      throw invalidUpload('SYNC_UPLOAD_JSON_INVALID');
    }
    if (!parsed || typeof parsed !== 'object') {
      throw invalidUpload('SYNC_UPLOAD_JSON_INVALID');
    }

    const record = plainToInstance(UpsertSyncRecordDto, parsed);
    const validationErrors = await validate(record, {
      whitelist: true,
      forbidNonWhitelisted: false,
    });
    if (validationErrors.length > 0 || record.syncId !== expectedSyncId) {
      throw invalidUpload('SYNC_UPLOAD_RECORD_INVALID');
    }
    return record;
  }
}

function invalidUpload(code: string): BadRequestException {
  return new BadRequestException({
    code,
    error: 'Chunked sync record failed validation.',
  });
}
