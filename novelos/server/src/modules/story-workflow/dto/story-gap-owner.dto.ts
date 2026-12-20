import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class StoryGapOwnerDto {
  @IsIn(['DOCUMENT', 'ENTITY'])
  kind!: 'DOCUMENT' | 'ENTITY';

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  sourcePath?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  label?: string;
}
