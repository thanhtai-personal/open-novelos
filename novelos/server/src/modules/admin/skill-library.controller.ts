import { Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ProtectedInternals } from '@server/root/common/decorators/admin-gpt-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminSkillQueryDto } from '@server/root/modules/admin/dto/admin-skill-query.dto';
import { SkillLibraryService } from '@server/root/modules/admin/skill-library.service';

@ApiRoles('editor', 'admin')
@ProtectedInternals()
@V1Controller('skills')
export class SkillLibraryController {
  constructor(private readonly skills: SkillLibraryService) {}

  @Get()
  list(@ApiRequest() request: Request, @Query() query: AdminSkillQueryDto) {
    return this.skills.list(request, query);
  }

  @Get(':id')
  detail(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.skills.detail(request, id);
  }

  @Post(':id/archive')
  archive(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.skills.archive(request, id);
  }
}
