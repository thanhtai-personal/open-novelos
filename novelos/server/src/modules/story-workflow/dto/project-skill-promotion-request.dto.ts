import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ProjectSkillPromotionRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
