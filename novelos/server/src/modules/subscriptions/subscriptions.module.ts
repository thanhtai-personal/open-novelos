import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { SubscriptionPlansController } from '@server/root/modules/subscriptions/subscription-plans.controller';
import { SubscriptionsController } from '@server/root/modules/subscriptions/subscriptions.controller';
import { SubscriptionsService } from '@server/root/modules/subscriptions/subscriptions.service';

@Module({
  imports: [AuthModule],
  controllers: [SubscriptionPlansController, SubscriptionsController],
  providers: [SubscriptionsService],
})
export class SubscriptionsModule {}
