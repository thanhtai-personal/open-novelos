import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { ApproveReviewDto } from '@server/root/modules/story-workflow/dto/approve-review.dto';
import { EditReviewDto } from '@server/root/modules/story-workflow/dto/edit-review.dto';
import { RejectReviewDto } from '@server/root/modules/story-workflow/dto/reject-review.dto';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';

@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/reviews')
export class StoryReviewsController {
  constructor(private readonly reviews: StoryReviewsService) {}

  @Get()
  list(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Query('status') status?: string,
  ) {
    return this.reviews.list(request, projectId, status);
  }

  @Get('outline-refinement-children')
  outlineRefinementChildren(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Query('parentDocumentId', new ParseUUIDPipe({ version: '4' }))
    parentDocumentId: string,
    @Query('parentVersionId', new ParseUUIDPipe({ version: '4' }))
    parentVersionId: string,
    @Query('parentStableId') parentStableId: string,
    @Query('includeStale') includeStale?: string,
  ) {
    return this.reviews.outlineRefinementChildren(
      request,
      projectId,
      parentDocumentId,
      parentVersionId,
      parentStableId,
      includeStale === 'true',
    );
  }

  @Get(':reviewId')
  detail(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('reviewId') reviewId: string,
  ) {
    return this.reviews.detail(request, projectId, reviewId);
  }

  @Post(':reviewId/edit')
  edit(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: EditReviewDto,
  ) {
    return this.reviews.edit(request, projectId, reviewId, dto);
  }

  @Post(':reviewId/approve')
  approve(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: ApproveReviewDto,
  ) {
    return this.reviews.approve(request, projectId, reviewId, dto);
  }

  @Post(':reviewId/reject')
  reject(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('reviewId') reviewId: string,
    @Body() dto: RejectReviewDto,
  ) {
    return this.reviews.reject(request, projectId, reviewId, dto);
  }
}
