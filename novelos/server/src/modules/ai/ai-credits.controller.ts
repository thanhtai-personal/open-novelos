import {
  Body,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import { AcceptAiPlatformTermsDto } from '@server/root/modules/ai/dto/accept-ai-platform-terms.dto';
import { CreateAiCreditPaymentDto } from '@server/root/modules/ai/dto/create-ai-credit-payment.dto';
import { ExecuteAiDto } from '@server/root/modules/ai/dto/execute-ai.dto';
import { UpsertAiProjectCredentialDto } from '@server/root/modules/ai/dto/upsert-ai-project-credential.dto';
import { hasBearerAccessToken } from '@server/root/common/supabase/request-token.util';

function requireBearer(request: Request): void {
  if (!hasBearerAccessToken(request)) {
    throw new UnauthorizedException('AI_BEARER_AUTH_REQUIRED');
  }
}

@V1Controller('ai')
export class AiCreditsController {
  constructor(private readonly aiCredits: AiCreditsService) {}

  @PublicApi()
  @Get('credit-packages')
  listPackages() {
    return this.aiCredits.listPackages();
  }

  @PublicApi()
  @Get('platform-status')
  getPlatformStatus() {
    return this.aiCredits.getPlatformStatus();
  }

  @Get('credits')
  getAccount(@ApiRequest() request: Request) {
    return this.aiCredits.getAccount(request);
  }

  @Get('credits/transactions')
  listTransactions(@ApiRequest() request: Request) {
    return this.aiCredits.listTransactions(request);
  }

  @Post('platform-terms/accept')
  acceptTerms(
    @ApiRequest() request: Request,
    @Body() dto: AcceptAiPlatformTermsDto,
  ) {
    requireBearer(request);
    return this.aiCredits.acceptTerms(request, dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('execute')
  execute(@ApiRequest() request: Request, @Body() dto: ExecuteAiDto) {
    requireBearer(request);
    return this.aiCredits.execute(request, dto);
  }

  @Post('credit-payments')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  createPayment(
    @ApiRequest() request: Request,
    @Body() dto: CreateAiCreditPaymentDto,
  ) {
    requireBearer(request);
    return this.aiCredits.createPayment(request, dto);
  }

  @Post('credit-payments/:orderCode/submit')
  submitPayment(
    @ApiRequest() request: Request,
    @Param('orderCode') orderCode: string,
  ) {
    requireBearer(request);
    return this.aiCredits.submitPayment(request, orderCode);
  }

  @Get('credit-payments/:orderCode')
  getPayment(
    @ApiRequest() request: Request,
    @Param('orderCode') orderCode: string,
  ) {
    return this.aiCredits.getPayment(request, orderCode);
  }

  @Get('projects/:projectId/credentials')
  getProjectCredentialStatus(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
  ) {
    requireBearer(request);
    return this.aiCredits.getProjectCredentialStatus(request, projectId);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Put('projects/:projectId/credentials/:provider')
  upsertProjectCredential(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('provider') provider: string,
    @Body() dto: UpsertAiProjectCredentialDto,
  ) {
    requireBearer(request);
    return this.aiCredits.upsertProjectCredential(
      request,
      projectId,
      provider,
      dto,
    );
  }

  @Delete('projects/:projectId/credentials/:provider')
  deleteProjectCredential(
    @ApiRequest() request: Request,
    @Param('projectId') projectId: string,
    @Param('provider') provider: string,
  ) {
    requireBearer(request);
    return this.aiCredits.deleteProjectCredential(request, projectId, provider);
  }
}
