import { Module } from '@nestjs/common';
import { StoryWorkflowModule } from '@server/root/modules/story-workflow/story-workflow.module';
import { WorkspaceSyncModule } from '@server/root/modules/workspace-sync/workspace-sync.module';
import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';

@Module({
  imports: [StoryWorkflowModule, WorkspaceSyncModule],
  providers: [StoryQueryGraphqlService],
  exports: [StoryQueryGraphqlService],
})
export class StoryQueryGraphqlModule {}
