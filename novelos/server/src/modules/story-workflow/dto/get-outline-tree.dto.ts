import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class GetOutlineTreeDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  rootStableId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxDepth?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  levels?: number[];

  @IsOptional()
  @IsArray()
  @IsIn(['ARC_OUTLINE', 'CHAPTER_OUTLINE'], { each: true })
  outlineTypes?: string[];

  @IsOptional()
  @IsBoolean()
  includeSummaries?: boolean;

  @IsOptional()
  @IsBoolean()
  includeChapters?: boolean;
}
