import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ImportStoryChapterDto {
  @IsString()
  @MaxLength(160)
  sourceId!: string;

  @IsInt()
  @Min(1)
  @Max(999999)
  chapterNumber!: number;

  @IsString()
  @MaxLength(500)
  title!: string;

  @IsString()
  @MaxLength(2000000)
  contentMd!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  sourcePath?: string;
}
