import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { NotionApiClientService } from '@server/root/modules/notion-sync/notion-api-client.service';
import { NotionConnectionService } from '@server/root/modules/notion-sync/notion-connection.service';
import { NotionSyncController } from '@server/root/modules/notion-sync/notion-sync.controller';
import { NotionSyncDataAccess } from '@server/root/modules/notion-sync/notion-sync.data-access';
import { NotionSyncService } from '@server/root/modules/notion-sync/notion-sync.service';
import { WorkspaceSyncModule } from '@server/root/modules/workspace-sync/workspace-sync.module';

@Module({
  imports: [AuthModule, WorkspaceSyncModule],
  controllers: [NotionSyncController],
  providers: [
    NotionApiClientService,
    NotionConnectionService,
    NotionSyncDataAccess,
    NotionSyncService,
  ],
  exports: [NotionSyncService],
})
export class NotionSyncModule {}
