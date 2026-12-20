import { IsString, MaxLength, MinLength } from 'class-validator';

export class StoryGapConflictDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  label!: string;
}
