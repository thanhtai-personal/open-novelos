import { Get, Param } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';

@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/story')
export class StoryHistoryController {
  constructor(private readonly reviews: StoryReviewsService) {}

  @Get(':targetType/:targetId/versions')
  versions(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('targetType') targetType: string,
    @Param('targetId') targetId: string,
  ) {
    return this.reviews.history(
      request,
      projectId,
      targetType.toUpperCase(),
      targetId,
    );
  }
}
