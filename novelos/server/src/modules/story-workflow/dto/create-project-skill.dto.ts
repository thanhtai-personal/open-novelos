import { IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ProjectSkillIndexingDto } from '@server/root/modules/story-workflow/dto/project-skill-indexing.dto';

export class CreateProjectSkillDto {
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  name!: string;

  @IsString()
  @MaxLength(1024)
  description!: string;

  @IsString()
  @MaxLength(32768)
  instructionMd!: string;

  @ValidateNested()
  @Type(() => ProjectSkillIndexingDto)
  indexing!: ProjectSkillIndexingDto;
}
