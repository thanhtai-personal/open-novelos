import {
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertStoryDto {
  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsString()
  authorName!: string;

  @IsOptional()
  @IsString()
  penName?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  coverUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  genre?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  totalChapters?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  freeChapterCount?: number;

  @IsOptional()
  @IsString()
  startedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  canonVersion?: string;

  @IsOptional()
  @IsString()
  copyrightNotice?: string;

  @IsOptional()
  @IsString()
  seoIntro?: string;
}
