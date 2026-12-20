import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { assembleSyncUpload } from '@server/root/modules/workspace-sync/workspace-sync-upload.util';

function chunkRow(
  index: number,
  chunk: Buffer,
  totalChunks: number,
  hash: string,
) {
  return {
    chunk_index: index,
    total_chunks: totalChunks,
    payload_hash: hash,
    chunk_base64: chunk.toString('base64'),
  };
}

describe('assembleSyncUpload', () => {
  it('reconstructs an ordered Unicode payload and verifies its SHA-256', () => {
    const payload = Buffer.from(
      JSON.stringify({ contentMd: 'Thiên Đạo'.repeat(20_000) }),
    );
    const hash = createHash('sha256').update(payload).digest('hex');
    const rows = [
      chunkRow(1, payload.subarray(48_000), 2, hash),
      chunkRow(0, payload.subarray(0, 48_000), 2, hash),
    ];

    expect(assembleSyncUpload(rows)).toBe(payload.toString('utf8'));
  });

  it('rejects an incomplete upload instead of writing a partial Cloud record', () => {
    const payload = Buffer.from('payload');
    const hash = createHash('sha256').update(payload).digest('hex');

    expect(() => assembleSyncUpload([chunkRow(1, payload, 2, hash)])).toThrow(
      BadRequestException,
    );
  });
});
