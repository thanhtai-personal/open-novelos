import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum SkillSynthesisReviewDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class ReviewSkillSynthesisProposalDto {
  @IsEnum(SkillSynthesisReviewDecision)
  decision!: SkillSynthesisReviewDecision;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
