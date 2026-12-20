import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type {
  AiExecutionMode,
  AiProvider,
} from '@server/root/modules/ai/ai-execution-policy';

export enum SkillSynthesisApprovalPolicy {
  MANUAL = 'MANUAL',
  AI_ALLOWED = 'AI_ALLOWED',
}

export class CreateSkillSynthesisRunDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  experienceIds!: string[];

  @IsEnum(SkillSynthesisApprovalPolicy)
  approvalPolicy!: SkillSynthesisApprovalPolicy;

  @IsEnum(['openai', 'anthropic', 'openai_compatible'])
  provider!: Exclude<AiProvider, 'ollama'>;

  @IsEnum(['byok', 'platform_credits'])
  mode!: Exclude<AiExecutionMode, 'ollama_local'>;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  model!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  apiKey?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  endpoint?: string;

  @IsBoolean()
  platformTermsAccepted!: boolean;

  @IsOptional()
  @IsUUID('4')
  billingProjectId?: string;
}
