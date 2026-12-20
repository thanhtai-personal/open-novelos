export type SupportChatProvider = "openai" | "anthropic";
export type SupportChatMessage = { role: "user" | "assistant"; text: string };

export const SUPPORT_CHAT_STORAGE_PREFIX: string;

export function supportChatStorageKey(
  projectId: string,
  provider: SupportChatProvider,
): string;

export function readSupportChatHistory(
  storage: Pick<Storage, "getItem"> | null | undefined,
  projectId: string,
  provider: SupportChatProvider,
): SupportChatMessage[];

export function writeSupportChatHistory(
  storage: Pick<Storage, "setItem"> | null | undefined,
  projectId: string,
  provider: SupportChatProvider,
  rows: SupportChatMessage[],
): boolean;
