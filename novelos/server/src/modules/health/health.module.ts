import { Module } from '@nestjs/common';
import { HealthController } from '@server/root/modules/health/health.controller';
import { HealthService } from '@server/root/modules/health/health.service';

@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
