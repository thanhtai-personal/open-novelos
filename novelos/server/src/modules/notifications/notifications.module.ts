import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { NotificationsController } from '@server/root/modules/notifications/notifications.controller';
import { NotificationsService } from '@server/root/modules/notifications/notifications.service';

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
