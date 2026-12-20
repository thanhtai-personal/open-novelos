import {
  IsBoolean,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PublishStoryMetadataDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  summary!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  coverUrl!: string;

  @IsBoolean()
  showAiGeneratedLabel!: boolean;

  @IsInt()
  @Min(0)
  @Max(100)
  aiUsagePercent!: number;
}
