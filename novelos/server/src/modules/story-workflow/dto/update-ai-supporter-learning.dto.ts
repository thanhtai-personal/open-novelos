import { IsBoolean } from 'class-validator';

export class UpdateAiSupporterLearningDto {
  @IsBoolean()
  enabled!: boolean;
}
