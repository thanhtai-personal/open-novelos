import { Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminCorrectionLearningService } from '@server/root/modules/admin/admin-correction-learning.service';
import { AdminCorrectionExperienceQueryDto } from '@server/root/modules/admin/dto/admin-correction-experience-query.dto';

@ApiRoles('admin')
@V1Controller('admin/correction-experiences')
export class AdminCorrectionLearningController {
  constructor(private readonly learning: AdminCorrectionLearningService) {}

  @Get()
  list(
    @ApiRequest() request: Request,
    @Query() query: AdminCorrectionExperienceQueryDto,
  ) {
    return this.learning.list(request, query);
  }

  @Get(':id')
  detail(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.learning.detail(request, id);
  }
}
