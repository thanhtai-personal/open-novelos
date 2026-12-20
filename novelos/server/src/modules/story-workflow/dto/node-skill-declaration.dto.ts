import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class NodeSkillDeclarationDto {
  @IsString()
  @MaxLength(160)
  stableId!: string;

  @IsUUID('4')
  skillId!: string;

  @IsInt()
  @Min(1)
  version!: number;

  @IsIn(['GENERATION', 'REVISION', 'CRITIQUE', 'VALIDATION'])
  usageStage!: 'GENERATION' | 'REVISION' | 'CRITIQUE' | 'VALIDATION';

  @IsOptional()
  @IsBoolean()
  appliedReported?: boolean;
}
