import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AuthorMcpController } from '@server/root/modules/author-mcp/author-mcp.controller';
import { AuthorMcpActivityDataAccess } from '@server/root/modules/author-mcp/author-mcp-activity.data-access';
import { AuthorMcpOperationService } from '@server/root/modules/author-mcp/author-mcp-operation.service';
import { AuthorMcpSessionPermissionDataAccess } from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';
import { StoryWorkflowModule } from '@server/root/modules/story-workflow/story-workflow.module';
import { WorkspaceSyncModule } from '@server/root/modules/workspace-sync/workspace-sync.module';
import { GithubSyncModule } from '@server/root/modules/github-sync/github-sync.module';
import { StoryQueryGraphqlModule } from '@server/root/modules/story-query-graphql/story-query-graphql.module';

@Module({
  imports: [
    AuthModule,
    StoryWorkflowModule,
    WorkspaceSyncModule,
    GithubSyncModule,
    StoryQueryGraphqlModule,
  ],
  controllers: [AuthorMcpController],
  providers: [
    AuthorMcpActivityDataAccess,
    AuthorMcpOperationService,
    AuthorMcpService,
    AuthorMcpSessionPermissionDataAccess,
  ],
})
export class AuthorMcpModule {}
