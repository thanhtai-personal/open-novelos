import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class UpsertChapterDto {
  @IsOptional()
  @IsIn(['vi', 'en', 'ko', 'ja', 'zh', 'th'])
  language?: string;

  @IsUUID()
  storyId!: string;

  @IsInt()
  @Min(1)
  chapterNumber!: number;

  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  excerpt?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  accessType?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCredit?: number;

  @IsOptional()
  @IsString()
  paidPublishAt?: string;

  @IsOptional()
  @IsString()
  freePublishAt?: string;

  @IsOptional()
  @IsString()
  syndicationPublishAt?: string;

  @IsOptional()
  @IsBoolean()
  hasAudio?: boolean;

  @IsOptional()
  @IsBoolean()
  hasRelatedExtra?: boolean;

  @IsOptional()
  @IsString()
  metaTitle?: string;

  @IsOptional()
  @IsString()
  metaDescription?: string;

  @IsOptional()
  @IsString()
  canonicalUrl?: string;

  @IsOptional()
  @IsString()
  editNote?: string;
}
