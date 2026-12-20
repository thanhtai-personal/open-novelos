import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpsertSubscriptionPlanDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(0)
  priceVnd!: number;

  @IsInt()
  @Min(1)
  durationDays!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  monthlyCredit?: number;

  @IsOptional()
  @IsBoolean()
  earlyAccess?: boolean;

  @IsOptional()
  @IsBoolean()
  audioAccess?: boolean;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
