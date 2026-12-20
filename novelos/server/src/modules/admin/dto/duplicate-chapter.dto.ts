import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class DuplicateChapterDto {
  @IsInt()
  @Min(1)
  chapterNumber!: number;

  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  status?: string;
}
