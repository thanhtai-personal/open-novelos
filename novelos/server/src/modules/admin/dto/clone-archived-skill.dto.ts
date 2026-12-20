import { IsString, Matches, MaxLength } from 'class-validator';

/** New name for an independently versioned clone of an archived project skill. */
export class CloneArchivedSkillDto {
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  name!: string;
}
