import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decodeSyncPayloadChunks,
  encodeSyncPayloadChunks,
  shouldRetrySyncUpload,
  shouldChunkSyncPayload,
} from "./sync-upload-chunks.mjs";

test("splits a Unicode sync payload by bytes and reconstructs it exactly", async () => {
  const payload = JSON.stringify({
    title: "Ghi Chép Địa Lý Thế Giới",
    contentMd: "Hồng Hoang · Thiên Đạo\n".repeat(8_000),
  });

  const upload = await encodeSyncPayloadChunks(payload, 48_000);

  assert.ok(upload.chunks.length > 1);
  assert.ok(
    upload.chunks.every(
      (chunk) => Buffer.from(chunk, "base64").byteLength <= 48_000,
    ),
  );
  assert.equal(decodeSyncPayloadChunks(upload.chunks), payload);
  assert.match(upload.payloadHash, /^[a-f0-9]{64}$/u);
});

test("uses chunk upload before a JSON request reaches the parser ceiling", () => {
  assert.equal(shouldChunkSyncPayload("x".repeat(80_001), 80_000), true);
  assert.equal(shouldChunkSyncPayload("x".repeat(80_000), 80_000), false);
});

test("retries transient chunk failures but not validation failures", () => {
  assert.equal(shouldRetrySyncUpload(0, 0, 3), true);
  assert.equal(shouldRetrySyncUpload(503, 1, 3), true);
  assert.equal(shouldRetrySyncUpload(429, 0, 3), true);
  assert.equal(shouldRetrySyncUpload(400, 0, 3), false);
  assert.equal(shouldRetrySyncUpload(503, 2, 3), false);
});
