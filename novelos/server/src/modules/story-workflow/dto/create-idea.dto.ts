import {
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateIdeaDto {
  @IsString()
  @MaxLength(300)
  title!: string;

  @IsString()
  @MaxLength(4000)
  summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(900000)
  contentMd?: string;

  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  priority?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  origin?: string;

  @IsOptional()
  @IsObject()
  usedResources?: Record<string, unknown>;
}
