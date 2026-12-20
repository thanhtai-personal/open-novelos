export interface EncodedSyncPayloadChunks {
  chunks: string[];
  payloadHash: string;
}

export function shouldChunkSyncPayload(
  payload: string,
  directLimitBytes: number,
): boolean;

export function shouldRetrySyncUpload(
  status: number,
  attempt: number,
  maxAttempts: number,
): boolean;

export function encodeSyncPayloadChunks(
  payload: string,
  chunkBytes: number,
): Promise<EncodedSyncPayloadChunks>;

export function decodeSyncPayloadChunks(chunks: string[]): string;
