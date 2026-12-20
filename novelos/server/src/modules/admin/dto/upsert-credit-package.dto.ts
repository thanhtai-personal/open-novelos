import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpsertCreditPackageDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(0)
  priceVnd!: number;

  @IsInt()
  @Min(1)
  creditAmount!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bonusCredit?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
