import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class CreateCopyrightReportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  fullName!: string;

  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsUrl({ require_protocol: true })
  @MaxLength(2000)
  infringementUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  copiedContent!: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(2000)
  screenshotUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsBoolean()
  consentToProcess!: boolean;
}
