export const AI_PLATFORM_TERMS_VERSION = "ai-platform-beta-v1";

export type AiProvider = "openai" | "anthropic" | "openai_compatible";
export type AiExecutionMode = "byok" | "platform_credits";

export type AiCreditAccount = {
  balance: number;
  lockedBalance: number;
  updatedAt: string | null;
  userId: string;
};

export type AiCreditPackage = {
  id: string;
  name: string;
  price_vnd: number;
  credit_amount: number;
  bonus_credit: number;
  active: boolean;
};

export type AiCreditPayment = {
  id: string;
  order_code: string;
  amount_money: number;
  credit_amount: number;
  status: string;
  bank_message_code: string | null;
  qr_url: string | null;
  note: string | null;
};

export type AiPlatformStatus = {
  enabled: boolean;
  providers: Array<"openai" | "anthropic">;
  termsVersion: string;
};

export type AiProjectCredentialStatus = {
  projectId: string;
  configured: { openai: boolean; anthropic: boolean };
};
