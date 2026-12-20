import { IsString, IsUUID } from 'class-validator';

export class CreateManualPaymentDto {
  @IsUUID()
  packageId!: string;

  @IsString()
  note!: string;
}
