import { Body, Get, Param, Patch } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { UpdateNotificationPreferencesDto } from '@server/root/modules/notifications/dto/update-notification-preferences.dto';
import { NotificationsService } from '@server/root/modules/notifications/notifications.service';

@V1Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  listNotifications(@ApiRequest() request: Request) {
    return this.notificationsService.listNotifications(request);
  }

  @Get('preferences')
  getPreferences(@ApiRequest() request: Request) {
    return this.notificationsService.getPreferences(request);
  }

  @Patch('preferences')
  updatePreferences(
    @ApiRequest() request: Request,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(request, dto);
  }

  @Patch(':id/read')
  markAsRead(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.notificationsService.markAsRead(request, id);
  }
}
