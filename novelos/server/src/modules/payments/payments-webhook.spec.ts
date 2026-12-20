import { createHmac } from 'node:crypto';
import { validate } from 'class-validator';
import { PaymentWebhookDto } from '@server/root/modules/payments/dto/payment-webhook.dto';
import { PaymentsService } from '@server/root/modules/payments/payments.service';

describe('Payment webhook trust and status', () => {
  const dto = {
    orderCode: 'order',
    providerTransactionId: 'transfer',
    status: 'paid',
  };
  function setup(secret?: string) {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { status: 'paid' }, error: null });
    const service = new PaymentsService(
      { paymentWebhookSecret: secret, isProduction: false } as never,
      {} as never,
      { createServiceRoleClient: () => ({ rpc }) } as never,
    );
    const rawBody = Buffer.from(JSON.stringify(dto));
    const headers = secret
      ? {
          'x-payment-signature': createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex'),
        }
      : {};
    return { service, rpc, request: { rawBody, headers, body: dto } };
  }

  it('accepts paid through the validation boundary', async () => {
    expect(await validate(Object.assign(new PaymentWebhookDto(), dto))).toEqual(
      [],
    );
  });
  it('rejects missing configuration even outside production', async () => {
    const { service, rpc, request } = setup();
    await expect(service.handleWebhook(request as never, dto)).rejects.toThrow(
      'Missing payment webhook secret',
    );
    expect(rpc).not.toHaveBeenCalled();
  });
  it('accepts authentic paid events', async () => {
    const { service, request } = setup('secret');
    expect(await service.handleWebhook(request as never, dto)).toEqual({
      status: 'paid',
    });
  });
  it('rejects a changed raw body', async () => {
    const { service, request } = setup('secret');
    request.rawBody = Buffer.from('{}');
    await expect(service.handleWebhook(request as never, dto)).rejects.toThrow(
      'Invalid payment webhook signature',
    );
  });
  it('rejects valid hex followed by nonhex garbage', async () => {
    const { service, request } = setup('secret');
    request.headers['x-payment-signature'] += 'junk';
    await expect(service.handleWebhook(request as never, dto)).rejects.toThrow(
      'Invalid payment webhook signature',
    );
  });
});
