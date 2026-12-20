import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export interface SyncUploadChunkRow {
  chunk_index: number;
  total_chunks: number;
  payload_hash: string;
  chunk_base64: string;
}

const MAX_ASSEMBLED_SYNC_PAYLOAD_BYTES = 8_000_000;

export function assembleSyncUpload(rows: SyncUploadChunkRow[]): string {
  if (rows.length === 0) throw invalidUpload('SYNC_UPLOAD_EMPTY');

  const ordered = [...rows].sort(
    (left, right) => left.chunk_index - right.chunk_index,
  );
  const { total_chunks: totalChunks, payload_hash: payloadHash } = ordered[0];
  if (
    totalChunks !== ordered.length ||
    ordered.some(
      (row, index) =>
        row.chunk_index !== index ||
        row.total_chunks !== totalChunks ||
        row.payload_hash !== payloadHash,
    )
  ) {
    throw invalidUpload('SYNC_UPLOAD_INCOMPLETE');
  }

  const chunks = ordered.map((row) => Buffer.from(row.chunk_base64, 'base64'));
  const payload = Buffer.concat(chunks);
  if (payload.byteLength > MAX_ASSEMBLED_SYNC_PAYLOAD_BYTES) {
    throw invalidUpload('SYNC_UPLOAD_TOO_LARGE');
  }
  if (createHash('sha256').update(payload).digest('hex') !== payloadHash) {
    throw invalidUpload('SYNC_UPLOAD_HASH_MISMATCH');
  }
  return payload.toString('utf8');
}

function invalidUpload(code: string): BadRequestException {
  return new BadRequestException({
    code,
    error: 'Chunked sync upload is invalid.',
  });
}
