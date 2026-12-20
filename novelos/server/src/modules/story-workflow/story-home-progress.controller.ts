import { Get, Param } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';

/** Studio Home: CURRENT outline depth + chapter-map counts for one project the author can access. */
@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/story-progress')
export class StoryHomeProgressController {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: StoryProjectDataAccess,
    private readonly context: StoryContextService,
  ) {}

  @Get()
  async get(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
  ) {
    const author = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      author.id,
      projectId,
      canAccessAllProjects(),
    );
    return this.context.getAuthorHomeProgress(project.id);
  }
}
