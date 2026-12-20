import { Body, Get, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { CreateSubscriptionDto } from '@server/root/modules/subscriptions/dto/create-subscription.dto';
import { SubscriptionsService } from '@server/root/modules/subscriptions/subscriptions.service';

@V1Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Post()
  createSubscription(
    @ApiRequest() request: Request,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptionsService.createSubscription(request, dto);
  }

  @Get('current')
  getCurrentSubscription(@ApiRequest() request: Request) {
    return this.subscriptionsService.getCurrentSubscription(request);
  }

  @Post('cancel')
  cancelCurrentSubscription(@ApiRequest() request: Request) {
    return this.subscriptionsService.cancelCurrentSubscription(request);
  }
}
