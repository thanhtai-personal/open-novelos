import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { GithubApiClientService } from '@server/root/modules/github-sync/github-api-client.service';
import { GithubConnectionService } from '@server/root/modules/github-sync/github-connection.service';
import { GithubPluginHandoffService } from '@server/root/modules/github-sync/github-plugin-handoff.service';
import { GithubSyncController } from '@server/root/modules/github-sync/github-sync.controller';
import { GithubSyncDataAccess } from '@server/root/modules/github-sync/github-sync.data-access';
import { GithubSyncService } from '@server/root/modules/github-sync/github-sync.service';
import { WorkspaceSyncModule } from '@server/root/modules/workspace-sync/workspace-sync.module';

@Module({
  imports: [AuthModule, WorkspaceSyncModule],
  controllers: [GithubSyncController],
  providers: [
    GithubApiClientService,
    GithubConnectionService,
    GithubPluginHandoffService,
    GithubSyncDataAccess,
    GithubSyncService,
  ],
  exports: [GithubSyncService],
})
export class GithubSyncModule {}
