import {
  IsBoolean,
  IsInt,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpsertAiCreditPackageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsInt()
  @Min(1)
  priceVnd!: number;

  @IsInt()
  @Min(1)
  creditAmount!: number;

  @IsInt()
  @Min(0)
  bonusCredit!: number;

  @IsBoolean()
  active!: boolean;
}
