import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class AdminSkillQueryDto {
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(20) language?: string;
  @IsOptional() @IsString() @MaxLength(80) genre?: string;
  @IsOptional()
  @IsIn(['writer', 'critic', 'reviser'])
  runtimeStage?: string;
  @IsOptional()
  @IsIn(['ACTIVE', 'DRAFT', 'DEPRECATED', 'ARCHIVED'])
  status?: string;
  @IsOptional()
  @IsIn(['NOT_REQUESTED', 'CANDIDATE', 'APPROVED_FOR_SYSTEM', 'REJECTED'])
  promotionStatus?: string;
  @IsOptional()
  @IsIn(['SYNC', 'USER', 'GPT', 'ADMIN_PROMOTION'])
  createdByType?: string;
  @IsOptional() @IsDateString() updatedFrom?: string;
  @IsOptional() @IsDateString() updatedTo?: string;
}
