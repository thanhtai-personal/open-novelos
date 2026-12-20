import { IsInt, IsString, IsUUID } from 'class-validator';

export class WalletAdjustmentDto {
  @IsUUID()
  userId!: string;

  @IsInt()
  amount!: number;

  @IsString()
  reason!: string;
}
