import { Body, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AnalyticsService } from '@server/root/modules/analytics/analytics.service';
import { TrackAnalyticsEventDto } from '@server/root/modules/analytics/dto/track-analytics-event.dto';

@PublicApi()
@V1Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Post('events')
  @HttpCode(202)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  track(@ApiRequest() request: Request, @Body() dto: TrackAnalyticsEventDto) {
    return this.analytics.track(request, dto);
  }
}
