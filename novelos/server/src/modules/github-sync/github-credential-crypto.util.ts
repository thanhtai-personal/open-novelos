import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const NONCE_BYTES = 12;
const KEY_BYTES = 32;

export type EncryptedGithubCredential = {
  ciphertext: string;
  nonce: string;
  authTag: string;
  keyVersion: number;
};

function encryptionKey(value: string | null | undefined): Buffer {
  const encoded = value?.trim();
  if (!encoded) {
    throw new Error('GITHUB_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED');
  }
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== KEY_BYTES || key.toString('base64') !== encoded) {
    throw new Error('GITHUB_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED');
  }
  return key;
}

export function encryptGithubCredential(
  plaintext: string,
  encodedKey: string | null | undefined,
  context: string,
): EncryptedGithubCredential {
  const key = encryptionKey(encodedKey);
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, nonce);
  cipher.setAAD(contextBuffer(context));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  return {
    ciphertext: ciphertext.toString('base64'),
    nonce: nonce.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    keyVersion: 1,
  };
}

export function decryptGithubCredential(
  encrypted: EncryptedGithubCredential,
  encodedKey: string | null | undefined,
  context: string,
): string {
  const key = encryptionKey(encodedKey);
  if (encrypted.keyVersion !== 1) {
    throw new Error('GITHUB_CREDENTIAL_KEY_VERSION_UNSUPPORTED');
  }
  try {
    const nonce = Buffer.from(encrypted.nonce, 'base64');
    const authTag = Buffer.from(encrypted.authTag, 'base64');
    const ciphertext = Buffer.from(encrypted.ciphertext, 'base64');
    if (nonce.length !== NONCE_BYTES || authTag.length !== 16) {
      throw new Error('GITHUB_CREDENTIAL_DECRYPT_FAILED');
    }
    const decipher = createDecipheriv(ALGORITHM, key, nonce);
    decipher.setAAD(contextBuffer(context));
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('GITHUB_CREDENTIAL_DECRYPT_FAILED');
  }
}

function contextBuffer(value: string): Buffer {
  const context = value.trim();
  if (!context) throw new Error('GITHUB_CREDENTIAL_CONTEXT_INVALID');
  return Buffer.from(context, 'utf8');
}
