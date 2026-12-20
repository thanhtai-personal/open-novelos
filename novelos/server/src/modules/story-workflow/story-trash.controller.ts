import { Body, Get, Param, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { HardDelete } from '@server/root/common/decorators/admin-gpt-access.decorator';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { PurgeStoryTrashDto } from '@server/root/modules/story-workflow/dto/purge-story-trash.dto';
import { StoryTrashService } from '@server/root/modules/story-workflow/story-trash.service';

@ApiRoles('editor', 'admin')
@V1Controller('projects/:projectId/trash')
export class StoryTrashController {
  constructor(private readonly trash: StoryTrashService) {}

  @Get()
  scan(@ApiRequest() request: Request, @Param('projectId') projectId: string) {
    return this.trash.scan(request, projectId);
  }

  @Post('purge')
  @HardDelete()
  purge(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Body() dto: PurgeStoryTrashDto,
  ) {
    return this.trash.purge(request, projectId, dto);
  }
}
