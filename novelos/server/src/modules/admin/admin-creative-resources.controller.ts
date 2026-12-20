import { Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminCreativeResourcesService } from '@server/root/modules/admin/admin-creative-resources.service';

@ApiRoles('admin')
@V1Controller('admin/story-resources')
export class AdminCreativeResourcesController {
  constructor(private readonly resources: AdminCreativeResourcesService) {}

  @Get('motifs')
  motifs(@ApiRequest() request: Request) {
    return this.resources.listMotifs(request);
  }

  @Get('styles')
  styles(@ApiRequest() request: Request) {
    return this.resources.listStyles(request);
  }

  @Post('motifs/:id/archive')
  archiveMotif(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.resources.archiveMotif(request, id);
  }

  @Post('styles/:id/archive')
  archiveStyle(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.resources.archiveStyle(request, id);
  }
}
