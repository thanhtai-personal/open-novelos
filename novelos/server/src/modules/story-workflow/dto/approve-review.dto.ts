import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ResourceFeedbackDto } from '@server/root/modules/story-workflow/dto/resource-feedback.dto';

export class ApproveReviewDto {
  @IsOptional()
  @IsString()
  expectedBaseVersionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  reviewNote?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ResourceFeedbackDto)
  resourceFeedback?: ResourceFeedbackDto[];
}
