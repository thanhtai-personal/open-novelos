import { IsUUID } from 'class-validator';

export class GenerateSyndicationScheduleDto {
  @IsUUID()
  storyId!: string;
}
