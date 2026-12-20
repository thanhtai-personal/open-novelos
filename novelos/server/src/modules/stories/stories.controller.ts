import { Get, Param, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { StoriesService } from '@server/root/modules/stories/stories.service';
import { normalizeChapterLanguage } from '@server/root/common/chapter-language';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('stories')
export class StoriesController {
  constructor(private readonly storiesService: StoriesService) {}

  @Get()
  listStories() {
    return this.storiesService.listStories();
  }

  @Get(':storySlug/chapters/:chapterSlug')
  getStoryChapter(
    @ApiRequest() request: Request,
    @Param('storySlug') storySlug: string,
    @Param('chapterSlug') chapterSlug: string,
    @Query('language') language?: string,
  ) {
    return this.storiesService.getStoryChapter(
      request,
      storySlug,
      chapterSlug,
      normalizeChapterLanguage(language),
    );
  }

  @Get(':slug')
  getStory(@Param('slug') slug: string, @Query('language') language?: string) {
    return this.storiesService.getStory(
      slug,
      normalizeChapterLanguage(language),
    );
  }

  @Get(':storySlug/chapters')
  listChapters(
    @Param('storySlug') storySlug: string,
    @Query('language') language?: string,
  ) {
    return this.storiesService.listChapters(
      storySlug,
      normalizeChapterLanguage(language),
    );
  }
}
