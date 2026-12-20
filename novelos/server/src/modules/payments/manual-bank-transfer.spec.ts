import {
  buildBankMessageCode,
  buildVietQrUrl,
} from '@server/root/modules/payments/manual-bank-transfer';

describe('manual bank transfer helpers', () => {
  it('builds a stable transfer message code from the order code', () => {
    expect(buildBankMessageCode('DEMO-ABC-123')).toBe('DEMO DEMO-ABC-123');
  });

  it('builds a VietQR URL when bank account config is present', () => {
    const qrUrl = buildVietQrUrl(
      {
        accountName: 'THIEN DAO CHI LO',
        accountNumber: '123456789',
        bankBin: '970436',
      },
      30000,
      'DEMO DEMO-ABC-123',
    );

    expect(qrUrl).toContain(
      'https://img.vietqr.io/image/970436-123456789-compact2.png',
    );
    expect(qrUrl).toContain('amount=30000');
    expect(qrUrl).toContain('addInfo=DEMO+DEMO-ABC-123');
  });
});
