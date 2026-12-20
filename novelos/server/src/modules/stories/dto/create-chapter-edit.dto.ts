import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateChapterEditDto {
  @IsUUID()
  sourceVersionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;
}
