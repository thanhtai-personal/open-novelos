import type { CloudApiErrorShape } from "@/modules/workspace-sync/domain/workspace-sync.types";

export class CloudApiError extends Error {
  readonly code?: string;
  readonly status: number;

  constructor(input: CloudApiErrorShape) {
    super(input.message);
    this.name = "CloudApiError";
    this.code = input.code;
    this.status = input.status;
  }
}

export function isCloudSyncConflict(error: unknown): boolean {
  return error instanceof CloudApiError && error.code === "SYNC_CONFLICT";
}
