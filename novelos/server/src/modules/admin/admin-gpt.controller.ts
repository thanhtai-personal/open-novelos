import { BadRequestException, Body, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminGptService } from '@server/root/modules/admin/admin-gpt.service';

export type AdminGptCommand = {
  type: string;
  id?: string;
  secondaryId?: string;
  payload: Record<string, unknown>;
};

type AdminGptActionRequest = {
  type: string;
  data: string;
};

@ApiRoles('admin')
@V1Controller('admin-gpt')
export class AdminGptController {
  constructor(private readonly adminGpt: AdminGptService) {}

  @Post('read')
  read(@ApiRequest() request: Request, @Body() body: AdminGptActionRequest) {
    return this.adminGpt.read(request, this.parseCommand(body));
  }

  @Post('content')
  content(@ApiRequest() request: Request, @Body() body: AdminGptActionRequest) {
    return this.adminGpt.content(request, this.parseCommand(body));
  }

  @Post('finance')
  finance(@ApiRequest() request: Request, @Body() body: AdminGptActionRequest) {
    return this.adminGpt.finance(request, this.parseCommand(body));
  }

  @Post('access')
  access(@ApiRequest() request: Request, @Body() body: AdminGptActionRequest) {
    return this.adminGpt.access(request, this.parseCommand(body));
  }

  @Post('operations')
  operations(
    @ApiRequest() request: Request,
    @Body() body: AdminGptActionRequest,
  ) {
    return this.adminGpt.operations(request, this.parseCommand(body));
  }

  private parseCommand(body: AdminGptActionRequest): AdminGptCommand {
    if (!body || typeof body.type !== 'string' || !body.type.trim()) {
      throw new BadRequestException(
        'type is required for this Admin GPT action',
      );
    }
    if (typeof body.data !== 'string') {
      throw new BadRequestException(
        'data must be a JSON string for this Admin GPT action',
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body.data || '{}');
    } catch {
      throw new BadRequestException(
        'data must contain valid JSON for this Admin GPT action',
      );
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new BadRequestException(
        'data JSON must be an object for this Admin GPT action',
      );
    }

    const data = parsed as Record<string, unknown>;
    const id =
      typeof data.id === 'string' && data.id.trim()
        ? data.id.trim()
        : undefined;
    const secondaryId =
      typeof data.secondaryId === 'string' && data.secondaryId.trim()
        ? data.secondaryId.trim()
        : undefined;
    const payload = { ...data };
    delete payload.id;
    delete payload.secondaryId;

    return {
      type: body.type.trim(),
      id,
      secondaryId,
      payload,
    };
  }
}
