import {
  Body,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  ApiRoles,
  PublicApi,
} from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { BindNotionProjectDto } from '@server/root/modules/notion-sync/dto/bind-notion-project.dto';
import { RunNotionSyncDto } from '@server/root/modules/notion-sync/dto/run-notion-sync.dto';
import { NotionConnectionService } from '@server/root/modules/notion-sync/notion-connection.service';
import { NotionSyncService } from '@server/root/modules/notion-sync/notion-sync.service';

@ApiRoles('editor', 'admin')
@V1Controller('notion-sync')
export class NotionSyncController {
  constructor(
    private readonly connections: NotionConnectionService,
    private readonly sync: NotionSyncService,
    private readonly config: AppConfigService,
  ) {}

  @Get('connection')
  status(@ApiRequest() request: Request) {
    return this.connections.status(request);
  }

  @Post('connection/start')
  start(@ApiRequest() request: Request) {
    return this.connections.start(request);
  }

  @Delete('connection')
  disconnect(@ApiRequest() request: Request) {
    return this.connections.disconnect(request);
  }

  @Get('oauth/callback')
  @PublicApi()
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() response: Response,
  ) {
    if (error) {
      return response.redirect(
        302,
        webRedirect(this.config.webBaseUrl, 'denied'),
      );
    }
    const redirectPath = await this.connections.callback(code, state);
    return response.redirect(
      302,
      new URL(
        redirectPath,
        `${this.config.webBaseUrl.replace(/\/+$/u, '')}/`,
      ).toString() + '?notion=connected',
    );
  }

  @Get('projects')
  projects(@ApiRequest() request: Request) {
    return this.sync.listCloudProjects(request);
  }

  @Get('pages')
  pages(@ApiRequest() request: Request, @Query('query') query?: string) {
    return this.sync.listPages(request, query);
  }

  @Get('projects/:projectId/binding')
  binding(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
  ) {
    return this.sync.getBinding(request, projectId);
  }

  @Put('projects/:projectId/binding')
  bind(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: BindNotionProjectDto,
  ) {
    return this.sync.bind(request, projectId, dto);
  }

  @Post('projects/:projectId/preview')
  preview(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: RunNotionSyncDto,
  ) {
    return this.sync.preview(request, projectId, dto.direction);
  }

  @Post('projects/:projectId/run')
  run(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: RunNotionSyncDto,
  ) {
    return this.sync.run(request, projectId, dto.direction);
  }
}

function webRedirect(webBaseUrl: string, status: 'denied') {
  const target = new URL(
    '/settings/notion-sync',
    `${webBaseUrl.replace(/\/+$/u, '')}/`,
  );
  target.searchParams.set('notion', status);
  return target.toString();
}
