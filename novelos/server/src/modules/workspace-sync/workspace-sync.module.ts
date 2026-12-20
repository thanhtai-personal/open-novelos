import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import { WorkspaceSyncManifestDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-sync-manifest.data-access';
import { WorkspaceRecordsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-records.data-access';
import { WorkspaceRecordVersionsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access';
import { WorkspaceRecordBrowseDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-browse.data-access';
import { WorkspaceResourcesDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-resources.data-access';
import { WorkspaceSkillsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-skills.data-access';
import { WorkspaceSyncUploadsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-sync-uploads.data-access';
import { WorkspaceSyncController } from '@server/root/modules/workspace-sync/workspace-sync.controller';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { WorkspaceSyncUploadService } from '@server/root/modules/workspace-sync/workspace-sync-upload.service';
import { WorkspaceOwnershipService } from '@server/root/modules/workspace-sync/workspace-ownership.service';
import { WorkspaceRecordHistoryService } from '@server/root/modules/workspace-sync/workspace-record-history.service';
import { WorkspaceRecordBrowseService } from '@server/root/modules/workspace-sync/workspace-record-browse.service';
import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';
import { StoryGraphSyncService } from '@server/root/modules/workspace-sync/story-graph-sync.service';

@Module({
  imports: [AuthModule],
  controllers: [WorkspaceSyncController],
  providers: [
    WorkspaceProjectDataAccess,
    WorkspaceSyncManifestDataAccess,
    WorkspaceRecordVersionsDataAccess,
    WorkspaceRecordsDataAccess,
    StoryRecordsDataAccess,
    WorkspaceRecordBrowseDataAccess,
    WorkspaceResourcesDataAccess,
    WorkspaceSkillsDataAccess,
    WorkspaceSyncUploadsDataAccess,
    WorkspaceSyncService,
    WorkspaceSyncUploadService,
    WorkspaceOwnershipService,
    WorkspaceRecordHistoryService,
    WorkspaceRecordBrowseService,
    StoryGraphProjectionDataAccess,
    StoryGraphSyncService,
  ],
  exports: [
    WorkspaceSyncService,
    WorkspaceRecordBrowseDataAccess,
    StoryGraphProjectionDataAccess,
  ],
})
export class WorkspaceSyncModule {}
