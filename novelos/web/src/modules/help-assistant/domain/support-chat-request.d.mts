export type SupportChatProvider = "openai" | "anthropic";

export function buildSupportChatRequest(input: {
  apiKey?: string;
  cloudProjectId?: string | null;
  history?: string;
  message: string;
  model: string;
  provider: SupportChatProvider;
  requestId: string;
}): {
  apiKey?: string;
  projectId?: string;
  history?: string;
  message: string;
  mode: "byok";
  model: string;
  platformTermsAccepted: false;
  provider: SupportChatProvider;
  requestId: string;
};
