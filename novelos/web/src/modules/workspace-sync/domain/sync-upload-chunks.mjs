const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function shouldChunkSyncPayload(payload, directLimitBytes) {
  return new TextEncoder().encode(payload).byteLength > directLimitBytes;
}

export function shouldRetrySyncUpload(status, attempt, maxAttempts) {
  if (attempt + 1 >= maxAttempts) return false;
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

export async function encodeSyncPayloadChunks(payload, chunkBytes) {
  if (!Number.isInteger(chunkBytes) || chunkBytes <= 0) {
    throw new Error("SYNC_CHUNK_SIZE_INVALID");
  }

  const bytes = new TextEncoder().encode(payload);
  const chunks = [];
  for (let offset = 0; offset < bytes.byteLength; offset += chunkBytes) {
    chunks.push(bytesToBase64(bytes.subarray(offset, offset + chunkBytes)));
  }

  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return {
    chunks,
    payloadHash: Array.from(new Uint8Array(digest), (value) =>
      value.toString(16).padStart(2, "0"),
    ).join(""),
  };
}

export function decodeSyncPayloadChunks(chunks) {
  const decoded = chunks.map(base64ToBytes);
  const byteLength = decoded.reduce((total, chunk) => total + chunk.byteLength, 0);
  const joined = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of decoded) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(joined);
}

function bytesToBase64(bytes) {
  let result = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const combined = (first << 16) | ((second ?? 0) << 8) | (third ?? 0);
    result += BASE64_ALPHABET[(combined >> 18) & 63];
    result += BASE64_ALPHABET[(combined >> 12) & 63];
    result += second === undefined ? "=" : BASE64_ALPHABET[(combined >> 6) & 63];
    result += third === undefined ? "=" : BASE64_ALPHABET[combined & 63];
  }
  return result;
}

function base64ToBytes(value) {
  const normalized = value.replace(/=+$/u, "");
  const result = new Uint8Array(Math.floor((normalized.length * 6) / 8));
  let buffer = 0;
  let bits = 0;
  let output = 0;
  for (const character of normalized) {
    const digit = BASE64_ALPHABET.indexOf(character);
    if (digit < 0) throw new Error("SYNC_CHUNK_BASE64_INVALID");
    buffer = (buffer << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      result[output] = (buffer >> bits) & 255;
      output += 1;
    }
  }
  return result;
}
