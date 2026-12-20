import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class EditReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(900000)
  contentMd?: string;

  @IsOptional()
  @IsObject()
  contentJson?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  changeSummary?: string;
}
