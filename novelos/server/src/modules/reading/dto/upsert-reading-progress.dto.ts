import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertReadingProgressDto {
  @IsString()
  @MaxLength(160)
  storySlug!: string;

  @IsString()
  @MaxLength(220)
  chapterSlug!: string;

  @IsInt()
  @Min(1)
  chapterNumber!: number;

  @IsString()
  @MaxLength(300)
  chapterTitle!: string;

  @IsOptional()
  @IsUUID()
  chapterId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  scrollPosition?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  readSeconds?: number;

  @IsOptional()
  @IsString()
  readAt?: string;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceLabel?: string;
}
