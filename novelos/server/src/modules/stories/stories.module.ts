import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { StoryWorkflowModule } from '@server/root/modules/story-workflow/story-workflow.module';
import { ChaptersController } from '@server/root/modules/stories/chapters.controller';
import { StoriesController } from '@server/root/modules/stories/stories.controller';
import { StoryPublicationController } from '@server/root/modules/stories/story-publication.controller';
import { StoryPublicationService } from '@server/root/modules/stories/story-publication.service';
import { StoriesService } from '@server/root/modules/stories/stories.service';

@Module({
  imports: [AuthModule, StoryWorkflowModule],
  controllers: [
    StoriesController,
    ChaptersController,
    StoryPublicationController,
  ],
  providers: [StoriesService, StoryPublicationService],
  exports: [StoriesService],
})
export class StoriesModule {}
