import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class PaymentWebhookDto {
  @IsString()
  @IsNotEmpty()
  orderCode!: string;

  @IsString()
  @IsNotEmpty()
  providerTransactionId!: string;

  @IsIn(['submitted', 'paid', 'failed', 'cancelled', 'refunded'])
  status!: string;

  @IsOptional()
  @IsString()
  provider?: string;
}
