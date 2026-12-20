import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ResourceFeedbackDto } from '@server/root/modules/story-workflow/dto/resource-feedback.dto';

export enum RejectReasonCode {
  CANON_CONFLICT = 'CANON_CONFLICT',
  VOICE_MISMATCH = 'VOICE_MISMATCH',
  LOW_ATTRACTION = 'LOW_ATTRACTION',
  OVERTECHNICAL = 'OVERTECHNICAL',
  PACING = 'PACING',
  CHARACTER_OOC = 'CHARACTER_OOC',
  POV_ERROR = 'POV_ERROR',
  REPETITION = 'REPETITION',
  STRUCTURE_WEAK = 'STRUCTURE_WEAK',
  WRONG_DIRECTION = 'WRONG_DIRECTION',
  RESOURCE_MISMATCH = 'RESOURCE_MISMATCH',
  AUTHOR_DIRECTION_CHANGE = 'AUTHOR_DIRECTION_CHANGE',
  OTHER = 'OTHER',
}

export class RejectReviewDto {
  @IsEnum(RejectReasonCode)
  reasonCode!: RejectReasonCode;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  reasonText?: string;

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
