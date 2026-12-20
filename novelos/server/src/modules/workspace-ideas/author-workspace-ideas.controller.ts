import { Body, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminWorkspaceIdeaQueryDto } from '@server/root/modules/admin/dto/admin-workspace-idea-query.dto';
import { UpsertAdminWorkspaceIdeaDto } from '@server/root/modules/admin/dto/upsert-admin-workspace-idea.dto';
import { AuthorWorkspaceIdeasService } from '@server/root/modules/workspace-ideas/author-workspace-ideas.service';

@ApiRoles('editor', 'admin')
@V1Controller('workspace/ideas')
export class AuthorWorkspaceIdeasController {
  constructor(private readonly ideas: AuthorWorkspaceIdeasService) {}

  @Get()
  list(
    @ApiRequest() request: Request,
    @Query() query: AdminWorkspaceIdeaQueryDto,
  ) {
    return this.ideas.list(request, query);
  }

  @Post()
  create(
    @ApiRequest() request: Request,
    @Body() dto: UpsertAdminWorkspaceIdeaDto,
  ) {
    return this.ideas.create(request, dto);
  }

  @Patch(':id')
  update(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertAdminWorkspaceIdeaDto,
  ) {
    return this.ideas.update(request, id, dto);
  }

  @Post(':id/archive')
  archive(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.ideas.archive(request, id);
  }

  @Post(':id/create-project')
  createProjectFromIdea(
    @ApiRequest() request: Request,
    @Param('id') id: string,
  ) {
    return this.ideas.createProjectFromIdea(request, id);
  }
}
