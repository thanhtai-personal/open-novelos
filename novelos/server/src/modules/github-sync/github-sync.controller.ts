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
import { BindGithubProjectDto } from '@server/root/modules/github-sync/dto/bind-github-project.dto';
import { CreateGithubRepositoryDto } from '@server/root/modules/github-sync/dto/create-github-repository.dto';
import { RunGithubSyncDto } from '@server/root/modules/github-sync/dto/run-github-sync.dto';
import { GithubConnectionService } from '@server/root/modules/github-sync/github-connection.service';
import { GithubSyncService } from '@server/root/modules/github-sync/github-sync.service';

@ApiRoles('editor', 'admin')
@V1Controller('github-sync')
export class GithubSyncController {
  constructor(
    private readonly connections: GithubConnectionService,
    private readonly sync: GithubSyncService,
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
    @Res() response: Response,
  ) {
    const redirectPath = await this.connections.callback(code, state);
    return response.redirect(
      302,
      githubWebRedirect(this.config.webBaseUrl, redirectPath, 'connected'),
    );
  }

  @Get('repositories')
  repositories(@ApiRequest() request: Request) {
    return this.sync.listRepositories(request);
  }

  @Post('repositories')
  createRepository(
    @ApiRequest() request: Request,
    @Body() dto: CreateGithubRepositoryDto,
  ) {
    return this.sync.createRepository(request, dto);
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
    @Body() dto: BindGithubProjectDto,
  ) {
    return this.sync.bind(request, projectId, dto);
  }

  @Post('projects/:projectId/preview')
  preview(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: RunGithubSyncDto,
  ) {
    return this.sync.preview(request, projectId, dto.direction);
  }

  @Post('projects/:projectId/run')
  run(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: RunGithubSyncDto,
  ) {
    return this.sync.run(request, projectId, dto.direction);
  }
}

function githubWebRedirect(
  webBaseUrl: string,
  path: string,
  status: 'connected' | 'error',
): string {
  const target = new URL(path, `${webBaseUrl.replace(/\/+$/u, '')}/`);
  target.searchParams.set('github', status);
  return target.toString();
}
