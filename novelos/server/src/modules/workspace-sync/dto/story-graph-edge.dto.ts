import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class StoryGraphEdgeDto {
  @IsString()
  @MaxLength(500)
  id!: string;

  @IsString()
  @MaxLength(120)
  kind!: string;

  @IsString()
  @MaxLength(300)
  from!: string;

  @IsString()
  @MaxLength(300)
  to!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  scope?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  role?: string;

  @IsOptional()
  @IsBoolean()
  context?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  asOfChapter?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  activeFromChapter?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  activeToChapter?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  availableFromChapter?: number;
}
