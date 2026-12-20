import { Body, Param, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { CorrectionExperiencesService } from '@server/root/modules/story-workflow/correction-experiences.service';
import { CaptureCorrectionExperienceDto } from '@server/root/modules/story-workflow/dto/capture-correction-experience.dto';

@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/correction-experiences')
export class CorrectionExperiencesController {
  constructor(private readonly experiences: CorrectionExperiencesService) {}

  @Post('capture')
  capture(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: CaptureCorrectionExperienceDto,
  ) {
    return this.experiences.capture(request, projectId, dto);
  }
}
