import { Get } from '@nestjs/common';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminLandingSettingsService } from '@server/root/modules/admin/admin-landing-settings.service';

@V1Controller('site-settings')
export class SiteSettingsController {
  constructor(private readonly settings: AdminLandingSettingsService) {}

  @Get('landing')
  @PublicApi()
  getLandingSettings() {
    return this.settings.getPublicLandingSettings();
  }
}
