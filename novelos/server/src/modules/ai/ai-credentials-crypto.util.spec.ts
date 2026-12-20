import {
  decryptAiCredential,
  encryptAiCredential,
} from '@server/root/modules/ai/ai-credentials-crypto.util';

const KEY = Buffer.alloc(32, 7).toString('base64');

describe('AI project credential encryption', () => {
  it('round-trips credentials using AES-GCM without storing plaintext', () => {
    const encrypted = encryptAiCredential('sk-secret-value', KEY);

    expect(encrypted.ciphertext).not.toContain('sk-secret-value');
    expect(encrypted.nonce).not.toBe(encrypted.authTag);
    expect(decryptAiCredential(encrypted, KEY)).toBe('sk-secret-value');
  });

  it('rejects modified ciphertext and credentials encrypted with another key', () => {
    const encrypted = encryptAiCredential('sk-secret-value', KEY);
    const tampered = {
      ...encrypted,
      ciphertext: `${encrypted.ciphertext.slice(0, -2)}AA`,
    };

    expect(() => decryptAiCredential(tampered, KEY)).toThrow(
      'AI_CREDENTIAL_DECRYPT_FAILED',
    );
    expect(() =>
      decryptAiCredential(encrypted, Buffer.alloc(32, 8).toString('base64')),
    ).toThrow('AI_CREDENTIAL_DECRYPT_FAILED');
  });

  it('fails closed for missing or malformed encryption keys', () => {
    expect(() => encryptAiCredential('sk-secret-value', undefined)).toThrow(
      'AI_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED',
    );
    expect(() => encryptAiCredential('sk-secret-value', 'not-base64')).toThrow(
      'AI_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED',
    );
  });
});
