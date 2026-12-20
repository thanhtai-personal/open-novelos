import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Min,
} from 'class-validator';

export class UpsertSyndicationDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsUUID()
  chapterId!: string;

  @IsString()
  platform!: string;

  @IsOptional()
  @IsDateString()
  plannedAt?: string;

  @IsOptional()
  @IsDateString()
  publishedAt?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  url?: string;

  @IsOptional()
  @IsIn(['not_posted', 'scheduled', 'posted', 'needs_fix', 'removed', 'failed'])
  status?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;

  @IsOptional()
  @IsString()
  note?: string;
}
