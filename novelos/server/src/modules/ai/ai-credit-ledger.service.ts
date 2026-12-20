import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AcceptAiPlatformTermsDto } from '@server/root/modules/ai/dto/accept-ai-platform-terms.dto';
import {
  AI_PLATFORM_TERMS_VERSION,
  getAiPlatformStatus,
} from '@server/root/modules/ai/ai-credit-policy';

type AiCreditAccountRow = {
  balance: number;
  locked_balance: number;
  updated_at: string;
  user_id: string;
};

type AiCreditPackageRow = {
  active: boolean;
  bonus_credit: number;
  credit_amount: number;
  id: string;
  name: string;
  price_vnd: number;
};

type RpcResult = { data: unknown; error: { message: string } | null };

export type ReserveAiCreditsInput = {
  projectId: string;
  requestId: string;
  provider: string;
  model: string;
  estimatedCredits: number;
  dailyCreditLimit: number;
};

export type SettleAiUsageInput = {
  usageId: string;
  actualCredits: number;
  inputTokens?: number;
  outputTokens?: number;
  status?: 'completed' | 'failed' | 'cancelled';
  errorCode?: string;
};

@Injectable()
export class AiCreditLedgerService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly supabase: SupabaseService,
  ) {}

  async getAccount(request: Request) {
    const user = await this.auth.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('ensure_ai_credit_account', {
      p_user_id: user.id,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    const row = data as AiCreditAccountRow | null;
    return {
      userId: user.id,
      balance: Number(row?.balance ?? 0),
      lockedBalance: Number(row?.locked_balance ?? 0),
      updatedAt: row?.updated_at ?? null,
    };
  }

  async listPackages() {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active')
      .eq('active', true)
      .order('price_vnd', { ascending: true })
      .returns<AiCreditPackageRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async listPackagesForAdmin(request: Request) {
    await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active,updated_at')
      .order('price_vnd', { ascending: true });
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  getPlatformStatus() {
    return getAiPlatformStatus(this.config);
  }

  async listTransactions(request: Request) {
    const user = await this.auth.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)
      .returns<unknown[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async acceptTerms(request: Request, dto: AcceptAiPlatformTermsDto) {
    const user = await this.auth.requireUser(request);
    if (!this.getPlatformStatus().enabled) {
      throw new BadRequestException('AI_PLATFORM_CREDITS_DISABLED');
    }
    if (!dto.accepted) {
      throw new BadRequestException('AI_PLATFORM_TERMS_REQUIRED');
    }
    if (dto.termsVersion !== AI_PLATFORM_TERMS_VERSION) {
      throw new BadRequestException('AI_PLATFORM_TERMS_VERSION_UNSUPPORTED');
    }
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('accept_ai_platform_terms', {
      p_user_id: user.id,
      p_terms_version: dto.termsVersion,
      p_ip_address: request.ip ?? null,
      p_user_agent: this.userAgent(request),
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async reserveCredits(userId: string, input: ReserveAiCreditsInput) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('reserve_ai_credits', {
      p_user_id: userId,
      p_project_id: input.projectId,
      p_request_id: input.requestId,
      p_provider: input.provider,
      p_model: input.model,
      p_estimated_credits: input.estimatedCredits,
      p_terms_version: AI_PLATFORM_TERMS_VERSION,
      p_daily_credit_limit: input.dailyCreditLimit,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async settleUsage(input: SettleAiUsageInput) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('settle_ai_usage', {
      p_usage_id: input.usageId,
      p_actual_credits: input.actualCredits,
      p_input_tokens: input.inputTokens ?? null,
      p_output_tokens: input.outputTokens ?? null,
      p_status: input.status ?? 'completed',
      p_error_code: input.errorCode ?? null,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  private userAgent(request: Request): string | null {
    const value = request.headers['user-agent'];
    if (Array.isArray(value)) {
      return typeof value[0] === 'string' ? value[0] : null;
    }
    return typeof value === 'string' ? value : null;
  }
}
