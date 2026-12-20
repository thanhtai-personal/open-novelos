import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class UpsertSyndicationProgressDto {
  @IsUUID()
  storyId!: string;

  @IsString()
  platform!: string;

  @IsInt()
  @Min(0)
  lastPublishedChapter!: number;

  @IsOptional()
  @IsIn(['active', 'paused', 'error'])
  status?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
