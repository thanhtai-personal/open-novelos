import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CorrectionLearningAnalysisDto } from '@server/root/modules/story-workflow/dto/correction-learning-analysis.dto';
import { CorrectionLearningChangeDto } from '@server/root/modules/story-workflow/dto/correction-learning-change.dto';

export enum CorrectionCaptureStatus {
  PENDING = 'PENDING',
  CAPTURED = 'CAPTURED',
  MISSING = 'MISSING',
  INVALID = 'INVALID',
  AI_FAILED = 'AI_FAILED',
}

export class CaptureCorrectionExperienceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(/^[A-Za-z0-9._:-]+$/)
  requestId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  taskType!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  documentKind!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sourceRef?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  provider?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  authorPrompt!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CorrectionLearningAnalysisDto)
  analysis?: CorrectionLearningAnalysisDto | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CorrectionLearningChangeDto)
  changeSet?: CorrectionLearningChangeDto[] | null;

  @IsEnum(CorrectionCaptureStatus)
  captureStatus!: CorrectionCaptureStatus;

  @IsBoolean()
  isTruncated!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  failureCode?: string | null;
}
