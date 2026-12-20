import { Get, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AnalyticsService } from '@server/root/modules/analytics/analytics.service';
import { AnalyticsDashboardQueryDto } from '@server/root/modules/analytics/dto/analytics-dashboard-query.dto';

@ApiRoles('admin')
@V1Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  dashboard(
    @ApiRequest() request: Request,
    @Query() query: AnalyticsDashboardQueryDto,
  ) {
    return this.analytics.dashboard(request, query);
  }
}
