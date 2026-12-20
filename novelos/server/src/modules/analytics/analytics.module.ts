import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AdminAnalyticsController } from '@server/root/modules/analytics/admin-analytics.controller';
import { AnalyticsController } from '@server/root/modules/analytics/analytics.controller';
import { AnalyticsService } from '@server/root/modules/analytics/analytics.service';

@Module({
  imports: [AuthModule],
  controllers: [AnalyticsController, AdminAnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
