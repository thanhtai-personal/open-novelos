import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewAdminSkillPromotionDto {
  @IsIn(['CANDIDATE', 'APPROVED_FOR_SYSTEM', 'REJECTED'])
  decision!: 'CANDIDATE' | 'APPROVED_FOR_SYSTEM' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
