import {
  decryptGithubCredential,
  encryptGithubCredential,
} from '@server/root/modules/github-sync/github-credential-crypto.util';

describe('GitHub credential encryption', () => {
  const key = Buffer.alloc(32, 7).toString('base64');
  const context = 'github:author-id:access';

  it('round-trips a token without storing plaintext', () => {
    const encrypted = encryptGithubCredential(
      'github-secret-token',
      key,
      context,
    );

    expect(encrypted.ciphertext).not.toContain('github-secret-token');
    expect(decryptGithubCredential(encrypted, key, context)).toBe(
      'github-secret-token',
    );
  });

  it('rejects ciphertext moved to another author or token purpose', () => {
    const encrypted = encryptGithubCredential(
      'github-secret-token',
      key,
      context,
    );

    expect(() =>
      decryptGithubCredential(encrypted, key, 'github:other-author:access'),
    ).toThrow('GITHUB_CREDENTIAL_DECRYPT_FAILED');
    expect(() =>
      decryptGithubCredential(encrypted, key, 'github:author-id:refresh'),
    ).toThrow('GITHUB_CREDENTIAL_DECRYPT_FAILED');
  });

  it('requires a dedicated 32-byte base64 key', () => {
    expect(() => encryptGithubCredential('token', '', context)).toThrow(
      'GITHUB_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED',
    );
    expect(() =>
      encryptGithubCredential('token', 'not-base64', context),
    ).toThrow('GITHUB_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED');
  });
});
