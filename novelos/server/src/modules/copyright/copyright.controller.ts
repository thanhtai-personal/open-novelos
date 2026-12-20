import { Body, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { CopyrightService } from '@server/root/modules/copyright/copyright.service';
import { CreateCopyrightReportDto } from '@server/root/modules/copyright/dto/create-copyright-report.dto';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('copyright')
export class CopyrightController {
  constructor(private readonly copyrightService: CopyrightService) {}

  @Post('reports')
  createReport(
    @ApiRequest() request: Request,
    @Body() dto: CreateCopyrightReportDto,
  ) {
    return this.copyrightService.createReport(request, dto);
  }
}
