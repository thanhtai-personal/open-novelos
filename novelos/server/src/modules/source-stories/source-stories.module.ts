import { Module } from '@nestjs/common';
import { SourceStoriesController } from '@server/root/modules/source-stories/source-stories.controller';
import { SourceStoriesService } from '@server/root/modules/source-stories/source-stories.service';

@Module({
  controllers: [SourceStoriesController],
  providers: [SourceStoriesService],
})
export class SourceStoriesModule {}
