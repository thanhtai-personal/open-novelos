import { Get } from '@nestjs/common';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { SubscriptionsService } from '@server/root/modules/subscriptions/subscriptions.service';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('subscription-plans')
export class SubscriptionPlansController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  listPlans() {
    return this.subscriptionsService.listPlans();
  }
}
