import { ArrayMaxSize, IsArray, IsString, MaxLength } from 'class-validator';

export class CorrectionLearningAnalysisDto {
  @IsString()
  @MaxLength(4000)
  summary!: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  issueTypes!: string[];

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  lessons!: string[];
}
