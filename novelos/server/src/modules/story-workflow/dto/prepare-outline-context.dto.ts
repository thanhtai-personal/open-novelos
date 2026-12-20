import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class PrepareOutlineContextDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  requestedResolutionLevel?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  scope!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  query?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  outputLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  conversationLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  authorLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  projectDefaultLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  projectStyleProfile?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  povCharacterIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  anchorNodeIds?: string[];
}
