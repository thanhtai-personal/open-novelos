import { Body, Get, Param, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { CreateManualPaymentDto } from '@server/root/modules/payments/dto/create-manual-payment.dto';
import { PaymentWebhookDto } from '@server/root/modules/payments/dto/payment-webhook.dto';
import { PaymentsService } from '@server/root/modules/payments/payments.service';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@V1Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('create')
  createManualPayment(
    @ApiRequest() request: Request,
    @Body() dto: CreateManualPaymentDto,
  ) {
    return this.paymentsService.createManualPayment(request, dto);
  }

  @Post('webhook')
  @PublicApi()
  handleWebhook(
    @ApiRequest() request: Request,
    @Body() dto: PaymentWebhookDto,
  ) {
    return this.paymentsService.handleWebhook(request, dto);
  }

  @Post(':orderCode/submit-transfer')
  submitManualPayment(
    @ApiRequest() request: Request,
    @Param('orderCode') orderCode: string,
  ) {
    return this.paymentsService.submitManualPayment(request, orderCode);
  }

  @Get(':orderCode')
  getPayment(
    @ApiRequest() request: Request,
    @Param('orderCode') orderCode: string,
  ) {
    return this.paymentsService.getPayment(request, orderCode);
  }
}
