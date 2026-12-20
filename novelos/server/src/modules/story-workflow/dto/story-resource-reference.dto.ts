import { IsString, MaxLength } from 'class-validator';

export class StoryResourceReferenceDto {
  @IsString()
  @MaxLength(120)
  id!: string;
}
