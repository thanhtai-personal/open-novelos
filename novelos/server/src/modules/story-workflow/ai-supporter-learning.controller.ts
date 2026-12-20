import { Body, Get, Param, Put } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { UpdateAiSupporterLearningDto } from '@server/root/modules/story-workflow/dto/update-ai-supporter-learning.dto';
import { AiSupporterLearningService } from '@server/root/modules/story-workflow/ai-supporter-learning.service';

@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/ai-supporter-learning')
export class AiSupporterLearningController {
  constructor(private readonly learning: AiSupporterLearningService) {}

  @Get()
  get(@ApiRequest() request: Request, @Param('projectId') projectId: string) {
    return this.learning.get(request, projectId);
  }

  @Put()
  update(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateAiSupporterLearningDto,
  ) {
    return this.learning.update(request, projectId, dto.enabled);
  }
}
