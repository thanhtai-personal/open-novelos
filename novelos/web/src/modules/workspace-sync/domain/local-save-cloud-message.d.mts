export type LocalSaveCloudMessageOutcome =
  | { status: "UNLINKED" | "OFFLINE" | "SIGNED_OUT" | "LOCAL_UNAVAILABLE" | "NOT_SYNCABLE" }
  | { status: "SYNCED"; changed: number }
  | { status: "CONFLICT"; sourceRef: string }
  | { status: "FAILED"; message: string };

export function localSaveCloudMessage(
  outcome: LocalSaveCloudMessageOutcome,
  t?: (vietnamese: string, english: string) => string,
): string;
