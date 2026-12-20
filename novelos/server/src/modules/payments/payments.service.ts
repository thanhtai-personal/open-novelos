import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { CreateManualPaymentDto } from '@server/root/modules/payments/dto/create-manual-payment.dto';
import type { PaymentWebhookDto } from '@server/root/modules/payments/dto/payment-webhook.dto';
import {
  buildBankMessageCode,
  buildVietQrUrl,
} from '@server/root/modules/payments/manual-bank-transfer';

type CreditPackageRow = {
  id: string;
  name: string;
  price_vnd: number;
  credit_amount: number;
  bonus_credit: number;
  active: boolean;
};

type PaymentRow = {
  amount_money?: number;
  bank_message_code?: string | null;
  credit_amount?: number;
  id: string;
  order_code: string;
  qr_url?: string | null;
  status: string;
};

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly config: AppConfigService,
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async listCreditPackages() {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active')
      .eq('active', true)
      .order('price_vnd', { ascending: true })
      .returns<CreditPackageRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async createManualPayment(request: Request, dto: CreateManualPaymentDto) {
    const user = await this.authService.requireUser(request);
    const creditPackage = await this.getCreditPackage(dto.packageId);
    const orderCode = this.buildOrderCode();
    const bankMessageCode = buildBankMessageCode(orderCode);
    const qrUrl = buildVietQrUrl(
      {
        accountName: this.config.manualPaymentAccountName,
        accountNumber: this.config.manualPaymentAccountNumber,
        bankBin: this.config.manualPaymentBankBin,
        qrTemplate: this.config.manualPaymentQrTemplate,
      },
      creditPackage.price_vnd,
      bankMessageCode,
    );
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('payments')
      .insert({
        user_id: user.id,
        package_id: creditPackage.id,
        order_code: orderCode,
        amount_money: creditPackage.price_vnd,
        credit_amount: creditPackage.credit_amount + creditPackage.bonus_credit,
        provider: 'manual_bank_transfer',
        status: 'pending',
        bank_message_code: bankMessageCode,
        qr_url: qrUrl,
        note: dto.note,
      })
      .select('*')
      .single<PaymentRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async submitManualPayment(request: Request, orderCode: string) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('submit_manual_payment', {
      p_user_id: user.id,
      p_order_code: orderCode,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async getPayment(request: Request, orderCode: string) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('payments')
      .select('*')
      .eq('user_id', user.id)
      .eq('order_code', orderCode)
      .maybeSingle<PaymentRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Payment not found');
    return data;
  }

  async handleWebhook(request: Request, dto: PaymentWebhookDto) {
    this.verifyWebhookSignature(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('confirm_payment_webhook', {
      p_order_code: dto.orderCode,
      p_provider_transaction_id: dto.providerTransactionId,
      p_status: dto.status,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  private async getCreditPackage(id: string): Promise<CreditPackageRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active')
      .eq('id', id)
      .eq('active', true)
      .maybeSingle<CreditPackageRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Credit package not found');
    return data;
  }

  private buildOrderCode(): string {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
    return `DEMO-${timestamp}-${random}`;
  }

  private verifyWebhookSignature(request: Request) {
    const secret = this.config.paymentWebhookSecret;
    if (!secret) {
      throw new BadRequestException('Missing payment webhook secret');
    }

    const providedSignature = this.readSignatureHeader(request);
    if (!providedSignature) {
      throw new BadRequestException('Missing payment webhook signature');
    }

    const expectedSignature = createHmac('sha256', secret)
      .update(this.readRawBody(request))
      .digest('hex');
    if (!this.sameSignature(providedSignature, expectedSignature)) {
      throw new BadRequestException('Invalid payment webhook signature');
    }
  }

  private readSignatureHeader(request: Request) {
    const value = request.headers['x-payment-signature'];
    return Array.isArray(value) ? value[0] : value;
  }

  private readRawBody(request: Request) {
    const rawBody = (request as Request & { rawBody?: Buffer }).rawBody;
    if (Buffer.isBuffer(rawBody)) return rawBody;
    return Buffer.from(JSON.stringify(request.body ?? {}));
  }

  private sameSignature(provided: string, expected: string) {
    if (!/^[a-f\d]{64}$/i.test(provided)) return false;
    const providedBuffer = Buffer.from(provided, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    return (
      providedBuffer.length === expectedBuffer.length &&
      timingSafeEqual(providedBuffer, expectedBuffer)
    );
  }
}
