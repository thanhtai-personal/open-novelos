import { Body, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminGptApiKeyService } from '@server/root/modules/auth/admin-gpt-api-key.service';
import { AuthService } from '@server/root/modules/auth/auth.service';

@ApiRoles('admin')
@V1Controller('admin/gpt-api-keys')
export class AdminGptApiKeyController {
  constructor(
    private readonly auth: AuthService,
    private readonly keys: AdminGptApiKeyService,
  ) {}

  @Get()
  async list(@ApiRequest() request: Request) {
    const admin = await this.auth.requireAdmin(request);
    return this.keys.list(admin.id);
  }

  @Post()
  async create(
    @ApiRequest() request: Request,
    @Body() body: { label?: string; expiresInDays?: number },
  ) {
    const admin = await this.auth.requireAdmin(request);
    return this.keys.create(admin, body.label, body.expiresInDays ?? 90);
  }

  @Post(':id/revoke')
  async revoke(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    const admin = await this.auth.requireAdmin(request);
    return this.keys.revoke(admin.id, id);
  }
}
