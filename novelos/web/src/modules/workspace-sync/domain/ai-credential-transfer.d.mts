export type AiCredentialTransferResult =
  | "empty"
  | "failed"
  | "cloud-saved-local-retained"
  | "migrated";

export function transferAiCredentialToCloud(input: {
  apiKey: string | null | undefined;
  saveCloud: (apiKey: string) => Promise<unknown>;
  clearLocal: () => Promise<unknown> | unknown;
}): Promise<AiCredentialTransferResult>;
