import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class GetPublisherChapterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  chapterNumber?: number;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  title?: string;
}
