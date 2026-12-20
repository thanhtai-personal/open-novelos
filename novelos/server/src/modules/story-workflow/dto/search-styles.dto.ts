import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SearchStylesDto {
  @IsString()
  @MaxLength(1000)
  query!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsIn(['STYLE_PROFILE', 'SCENE_DESCRIPTION'], { each: true })
  kinds?: Array<'STYLE_PROFILE' | 'SCENE_DESCRIPTION'>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
