import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class ReviewChapterConceptBankDto {
  @IsUUID()
  chapterId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  candidates!: string[];

  @IsOptional()
  @IsUUID()
  conceptBankId?: string;
}
