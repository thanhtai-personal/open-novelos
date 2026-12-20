import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from '@server/root/common/common.module';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AdminModule } from '@server/root/modules/admin/admin.module';
import { WorkspaceIdeasModule } from '@server/root/modules/workspace-ideas/workspace-ideas.module';
import { CopyrightModule } from '@server/root/modules/copyright/copyright.module';
import { HealthModule } from '@server/root/modules/health/health.module';
import { NotificationsModule } from '@server/root/modules/notifications/notifications.module';
import { PaymentsModule } from '@server/root/modules/payments/payments.module';
import { ReadingModule } from '@server/root/modules/reading/reading.module';
import { StoriesModule } from '@server/root/modules/stories/stories.module';
import { SourceStoriesModule } from '@server/root/modules/source-stories/source-stories.module';
import { SubscriptionsModule } from '@server/root/modules/subscriptions/subscriptions.module';
import { WalletModule } from '@server/root/modules/wallet/wallet.module';
import { StoryWorkflowModule } from '@server/root/modules/story-workflow/story-workflow.module';
import { WorkspaceSyncModule } from '@server/root/modules/workspace-sync/workspace-sync.module';
import { ApiRoleGuard } from '@server/root/common/guards/api-role.guard';
import { AiModule } from '@server/root/modules/ai/ai.module';
import { AnalyticsModule } from '@server/root/modules/analytics/analytics.module';
import { AuthorMcpModule } from '@server/root/modules/author-mcp/author-mcp.module';
import { GithubSyncModule } from '@server/root/modules/github-sync/github-sync.module';
import { NotionSyncModule } from '@server/root/modules/notion-sync/notion-sync.module';

@Module({
  imports: [
    CommonModule,
    ThrottlerModule.forRootAsync({
      imports: [CommonModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => [
        {
          limit: config.apiRateLimitPerMinute,
          ttl: 60_000,
        },
      ],
    }),
    HealthModule,
    AuthModule,
    AuthorMcpModule,
    GithubSyncModule,
    NotionSyncModule,
    CopyrightModule,
    StoriesModule,
    SourceStoriesModule,
    WalletModule,
    ReadingModule,
    NotificationsModule,
    PaymentsModule,
    SubscriptionsModule,
    AdminModule,
    WorkspaceIdeasModule,
    StoryWorkflowModule,
    WorkspaceSyncModule,
    AiModule,
    AnalyticsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: ApiRoleGuard },
  ],
})
export class AppModule {}
