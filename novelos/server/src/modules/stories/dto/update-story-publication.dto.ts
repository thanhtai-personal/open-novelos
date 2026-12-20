import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateStoryPublicationDto {
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  showAiGeneratedLabel?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  aiUsagePercent?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  summary?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  coverUrl?: string;
}
