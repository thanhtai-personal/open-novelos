const DEFAULT_MAX_BATCH_BYTES = 2_000_000;

export function buildPublicationBatches(chapters, maxBatchBytes = DEFAULT_MAX_BATCH_BYTES) {
  if (!Number.isFinite(maxBatchBytes) || maxBatchBytes <= 0) {
    throw new Error("maxBatchBytes must be positive");
  }

  const batches = [];
  let current = [];

  for (const chapter of chapters) {
    const candidate = [...current, chapter];
    if (current.length > 0 && payloadBytes(candidate) > maxBatchBytes) {
      batches.push(current);
      current = [chapter];
    } else {
      current = candidate;
    }
  }

  if (current.length > 0) batches.push(current);
  return batches;
}

export function publicationPayloadBytes(chapters) {
  return payloadBytes(chapters);
}

function payloadBytes(chapters) {
  // The request crosses the browser BFF boundary, where URL-safe encoding may
  // expand punctuation and non-ASCII prose. Budget against that larger wire
  // representation so a batch cannot pass here and then exceed the parser cap.
  return new TextEncoder()
    .encode(JSON.stringify({ chapters }))
    .reduce((total, byte) => total + (isUriComponentByte(byte) ? 1 : 3), 0);
}

function isUriComponentByte(byte) {
  return (
    (byte >= 0x41 && byte <= 0x5a) ||
    (byte >= 0x61 && byte <= 0x7a) ||
    (byte >= 0x30 && byte <= 0x39) ||
    [0x2d, 0x5f, 0x2e, 0x21, 0x7e, 0x2a, 0x27, 0x28, 0x29].includes(byte)
  );
}
