import { PaymentsService } from '@server/root/modules/payments/payments.service';

describe('manual payment order codes', () => {
  it('uses a UUID-derived high-entropy suffix', async () => {
    const packageRow = {
      id: 'package-1',
      name: 'Starter',
      price_vnd: 50_000,
      credit_amount: 100,
      bonus_credit: 0,
      active: true,
    };
    const savedPayment = { id: 'payment-1', order_code: 'placeholder' };
    const paymentQuery = {
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: savedPayment, error: null }),
    };
    const client = {
      from: jest.fn((table: string) => {
        if (table === 'credit_packages') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            maybeSingle: jest
              .fn()
              .mockResolvedValue({ data: packageRow, error: null }),
          };
        }
        return {
          insert: jest.fn().mockReturnValue(paymentQuery),
        };
      }),
    };
    const service = new PaymentsService(
      {
        manualPaymentAccountName: 'NovelOS',
        manualPaymentAccountNumber: '123456',
        manualPaymentBankBin: '970415',
        manualPaymentQrTemplate: 'compact2',
      } as never,
      { requireUser: jest.fn().mockResolvedValue({ id: 'user-1' }) } as never,
      { createServiceRoleClient: jest.fn().mockReturnValue(client) } as never,
    );

    await service.createManualPayment({} as never, {
      packageId: packageRow.id,
      note: 'test',
    });

    const paymentInsert = client.from.mock.results[1]?.value.insert;
    const payload = paymentInsert.mock.calls[0]?.[0] as {
      order_code: string;
    };
    expect(payload.order_code).toMatch(/^DEMO-[A-Z0-9]+-[0-9A-F]{12}$/);
  });
});
