import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { RejectPaymentDto } from '@server/root/modules/admin/dto/reject-payment.dto';
import type { CreateAiCreditPaymentDto } from '@server/root/modules/ai/dto/create-ai-credit-payment.dto';
import type { UpsertAiCreditPackageDto } from '@server/root/modules/ai/dto/upsert-ai-credit-package.dto';
import { getAiPlatformStatus } from '@server/root/modules/ai/ai-credit-policy';
import {
  buildBankMessageCode,
  buildVietQrUrl,
} from '@server/root/modules/payments/manual-bank-transfer';

type AiCreditPackageRow = {
  active: boolean;
  bonus_credit: number;
  credit_amount: number;
  id: string;
  name: string;
  price_vnd: number;
};

type AiCreditPaymentRow = Record<string, unknown>;
type RpcResult = { data: unknown; error: { message: string } | null };

@Injectable()
export class AiCreditPaymentsService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly supabase: SupabaseService,
  ) {}

  async createPayment(request: Request, dto: CreateAiCreditPaymentDto) {
    const user = await this.auth.requireUser(request);
    if (!getAiPlatformStatus(this.config).enabled) {
      throw new BadRequestException('AI_PLATFORM_CREDITS_DISABLED');
    }
    const client = this.supabase.createServiceRoleClient();
    const { data: packageRow, error: packageError } = await client
      .from('ai_credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active')
      .eq('id', dto.packageId)
      .eq('active', true)
      .maybeSingle<AiCreditPackageRow>();
    if (packageError) throw new BadRequestException(packageError.message);
    if (!packageRow) throw new NotFoundException('AI credit package not found');

    const orderCode = this.buildOrderCode();
    const bankMessageCode = buildBankMessageCode(`AI ${orderCode}`);
    const qrUrl = buildVietQrUrl(
      {
        accountName: this.config.manualPaymentAccountName,
        accountNumber: this.config.manualPaymentAccountNumber,
        bankBin: this.config.manualPaymentBankBin,
        qrTemplate: this.config.manualPaymentQrTemplate,
      },
      packageRow.price_vnd,
      bankMessageCode,
    );
    const { data, error } = await client
      .from('ai_credit_payments')
      .insert({
        user_id: user.id,
        package_id: packageRow.id,
        order_code: orderCode,
        amount_money: packageRow.price_vnd,
        credit_amount: packageRow.credit_amount + packageRow.bonus_credit,
        provider: 'manual_bank_transfer',
        status: 'pending',
        bank_message_code: bankMessageCode,
        qr_url: qrUrl,
        note: dto.note?.trim() || null,
      })
      .select('*')
      .single<AiCreditPaymentRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async submitPayment(request: Request, orderCode: string) {
    const user = await this.auth.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_payments')
      .update({ status: 'submitted', submitted_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('order_code', orderCode)
      .in('status', ['pending'])
      .select('*')
      .maybeSingle<AiCreditPaymentRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) {
      throw new NotFoundException('AI payment not found or already submitted');
    }
    return data;
  }

  async getPayment(request: Request, orderCode: string) {
    const user = await this.auth.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_payments')
      .select('*')
      .eq('user_id', user.id)
      .eq('order_code', orderCode)
      .maybeSingle<AiCreditPaymentRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('AI payment not found');
    return data;
  }

  async listPaymentsForAdmin(request: Request) {
    await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('ai_credit_payments')
      .select('*,ai_credit_packages(name,credit_amount,bonus_credit)')
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<unknown[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async upsertPackageForAdmin(
    request: Request,
    packageId: string | undefined,
    dto: UpsertAiCreditPackageDto,
  ) {
    await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = {
      name: dto.name.trim(),
      price_vnd: dto.priceVnd,
      credit_amount: dto.creditAmount,
      bonus_credit: dto.bonusCredit,
      active: dto.active,
      updated_at: new Date().toISOString(),
    };
    const query = packageId
      ? client.from('ai_credit_packages').update(payload).eq('id', packageId)
      : client.from('ai_credit_packages').insert(payload);
    const { data, error } = await query
      .select('id,name,price_vnd,credit_amount,bonus_credit,active,updated_at')
      .single();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async confirmPaymentForAdmin(request: Request, paymentId: string) {
    const actor = await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('confirm_ai_credit_payment', {
      p_actor_id: actor.id,
      p_payment_id: paymentId,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async rejectPaymentForAdmin(
    request: Request,
    paymentId: string,
    dto: RejectPaymentDto,
  ) {
    const actor = await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('reject_ai_credit_payment', {
      p_actor_id: actor.id,
      p_payment_id: paymentId,
      p_reason: dto.reason.trim(),
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  private buildOrderCode() {
    return `AI-${Date.now().toString(36).toUpperCase()}-${randomUUID()
      .replaceAll('-', '')
      .slice(0, 12)
      .toUpperCase()}`;
  }
}
