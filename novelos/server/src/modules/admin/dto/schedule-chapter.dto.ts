import { IsDateString, IsOptional } from 'class-validator';

export class ScheduleChapterDto {
  @IsDateString()
  publishAt!: string;

  @IsOptional()
  @IsDateString()
  freePublishAt?: string;

  @IsOptional()
  @IsDateString()
  syndicationPublishAt?: string;
}
