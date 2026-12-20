import { Get, Param, Query } from '@nestjs/common';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { SourceStoriesService } from '@server/root/modules/source-stories/source-stories.service';
import { normalizeChapterLanguage } from '@server/root/common/chapter-language';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('source-stories')
export class SourceStoriesController {
  constructor(private readonly sourceStoriesService: SourceStoriesService) {}

  @Get(':storySlug')
  getStory(
    @Param('storySlug') storySlug: string,
    @Query('language') language?: string,
  ) {
    return this.sourceStoriesService.getStory(
      storySlug,
      normalizeChapterLanguage(language),
    );
  }

  @Get(':storySlug/chapters/:chapterId')
  getChapter(
    @Param('storySlug') storySlug: string,
    @Param('chapterId') chapterId: string,
    @Query('language') language?: string,
  ) {
    return this.sourceStoriesService.getChapter(
      storySlug,
      chapterId,
      normalizeChapterLanguage(language),
    );
  }
}
