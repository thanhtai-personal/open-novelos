import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { StoryGapConflictDto } from '@server/root/modules/story-workflow/dto/story-gap-conflict.dto';
import { StoryGapOwnerDto } from '@server/root/modules/story-workflow/dto/story-gap-owner.dto';

export class ClassifyStoryGapDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  query!: string;

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  missingItems!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StoryGapOwnerDto)
  candidateSources?: StoryGapOwnerDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StoryGapOwnerDto)
  staleSources?: StoryGapOwnerDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => StoryGapConflictDto)
  conflicts?: StoryGapConflictDto[];

  @IsOptional()
  @IsBoolean()
  searchCompleted?: boolean;

  @IsOptional()
  @IsBoolean()
  suitableOwnerFound?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  authorIntentQuestion?: string;
}
