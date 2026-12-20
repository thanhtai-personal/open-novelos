import { Get, Param, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { StoriesService } from '@server/root/modules/stories/stories.service';
import { normalizeChapterLanguage } from '@server/root/common/chapter-language';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('chapters')
export class ChaptersController {
  constructor(private readonly storiesService: StoriesService) {}

  @Get(':slug')
  getChapter(
    @ApiRequest() request: Request,
    @Param('slug') slug: string,
    @Query('language') language?: string,
  ) {
    return this.storiesService.getChapter(
      request,
      slug,
      normalizeChapterLanguage(language),
    );
  }
}
