import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ProtectedInternals } from '@server/root/common/decorators/admin-gpt-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminSkillsService } from '@server/root/modules/admin/admin-skills.service';
import { AdminSkillQueryDto } from '@server/root/modules/admin/dto/admin-skill-query.dto';
import { ReviewAdminSkillPromotionDto } from '@server/root/modules/admin/dto/review-admin-skill-promotion.dto';
import { CloneArchivedSkillDto } from '@server/root/modules/admin/dto/clone-archived-skill.dto';

@ApiRoles('admin')
@ProtectedInternals()
@V1Controller('admin/skills')
export class AdminSkillsController {
  constructor(private readonly adminSkills: AdminSkillsService) {}

  @Get()
  listProjectSkills(
    @ApiRequest() request: Request,
    @Query() query: AdminSkillQueryDto,
  ) {
    return this.adminSkills.list(request, query);
  }

  @Get(':id')
  projectSkillDetail(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.adminSkills.detail(request, id);
  }

  @Post(':id/promotion-review')
  reviewProjectSkillPromotion(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReviewAdminSkillPromotionDto,
  ) {
    return this.adminSkills.reviewPromotion(request, id, dto);
  }

  @Post(':id/archive')
  archiveProjectSkill(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.adminSkills.archive(request, id);
  }

  @Post(':id/restore')
  restoreProjectSkill(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.adminSkills.restore(request, id);
  }

  @Post(':id/clone')
  cloneArchivedProjectSkill(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CloneArchivedSkillDto,
  ) {
    return this.adminSkills.cloneArchived(request, id, dto);
  }

  @Get(':id/promotion-package')
  projectSkillPromotionPackage(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.adminSkills.preparePromotionPackage(request, id);
  }
}
