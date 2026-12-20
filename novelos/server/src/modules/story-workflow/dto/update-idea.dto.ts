import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class UpdateIdeaDto {
  @IsUUID()
  targetIdeaId!: string;

  @IsDateString()
  expectedRevision!: string;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(4000)
  summary!: string;

  @IsString()
  @MaxLength(900000)
  contentMd!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  tags?: string[];

  @IsString()
  @MaxLength(4000)
  reason!: string;

  @IsString()
  @MaxLength(80)
  knowledgeVersion!: string;
}
