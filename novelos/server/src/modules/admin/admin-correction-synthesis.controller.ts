import { Body, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminCorrectionSynthesisService } from '@server/root/modules/admin/admin-correction-synthesis.service';
import { CreateSkillSynthesisRunDto } from '@server/root/modules/admin/dto/create-skill-synthesis-run.dto';
import { ReviewSkillSynthesisProposalDto } from '@server/root/modules/admin/dto/review-skill-synthesis-proposal.dto';

@ApiRoles('admin')
@V1Controller('admin/correction-learning')
export class AdminCorrectionSynthesisController {
  constructor(private readonly synthesis: AdminCorrectionSynthesisService) {}

  @Post('synthesis-runs')
  createRun(
    @ApiRequest() request: Request,
    @Body() dto: CreateSkillSynthesisRunDto,
  ) {
    return this.synthesis.createRun(request, dto);
  }

  @Get('synthesis-runs/:id')
  getRun(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.synthesis.getRun(request, id);
  }

  @Get('synthesis-runs/:id/proposals')
  listProposals(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.synthesis.listProposals(request, id);
  }

  @Post('proposals/:id/review')
  reviewProposal(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReviewSkillSynthesisProposalDto,
  ) {
    return this.synthesis.reviewProposal(request, id, dto);
  }
}
