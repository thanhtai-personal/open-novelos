import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SaveChapterEditDto {
  @IsString()
  @MinLength(1)
  contentMd!: string;

  @IsDateString()
  expectedUpdatedAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;
}
