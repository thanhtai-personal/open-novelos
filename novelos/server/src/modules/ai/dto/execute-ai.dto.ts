import {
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

export class ExecuteAiDto {
  @IsOptional()
  @IsUUID('4')
  projectId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  requestId!: string;

  @IsEnum(['openai', 'anthropic', 'openai_compatible'])
  provider!: Exclude<AiProvider, 'ollama'>;

  @IsEnum(['byok', 'platform_credits'])
  mode!: Exclude<AiExecutionMode, 'ollama_local'>;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  model!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20_000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60_000)
  context?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30_000)
  history?: string;

  // BYOK keys are accepted only for this request and are never persisted.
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
}
