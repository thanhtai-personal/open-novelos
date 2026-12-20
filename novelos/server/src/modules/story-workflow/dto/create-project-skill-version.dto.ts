import { IsInt, Max, Min } from 'class-validator';
import { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';

export class CreateProjectSkillVersionDto extends CreateProjectSkillDto {
  @IsInt()
  @Min(1)
  @Max(2147483646)
  expectedVersion!: number;
}
