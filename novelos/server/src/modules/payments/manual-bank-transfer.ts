export type ManualBankTransferConfig = {
  accountName?: string | null;
  accountNumber?: string | null;
  bankBin?: string | null;
  qrTemplate?: string | null;
};

export function buildBankMessageCode(orderCode: string) {
  return `DEMO ${orderCode}`.trim();
}

export function buildVietQrUrl(
  config: ManualBankTransferConfig,
  amount: number,
  messageCode: string,
) {
  if (!config.bankBin || !config.accountNumber) return null;

  const template = config.qrTemplate ?? 'compact2';
  const url = new URL(
    `https://img.vietqr.io/image/${config.bankBin}-${config.accountNumber}-${template}.png`,
  );
  url.searchParams.set('amount', String(amount));
  url.searchParams.set('addInfo', messageCode);
  if (config.accountName)
    url.searchParams.set('accountName', config.accountName);
  return url.toString();
}
