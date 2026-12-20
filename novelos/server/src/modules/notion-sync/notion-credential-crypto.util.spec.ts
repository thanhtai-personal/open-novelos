import {
  decryptNotionCredential,
  encryptNotionCredential,
} from '@server/root/modules/notion-sync/notion-credential-crypto.util';

const key = Buffer.alloc(32, 7).toString('base64');

describe('Notion credential encryption', () => {
  it('round-trips tokens only with the same author-bound context', () => {
    const encrypted = encryptNotionCredential(
      'notion-access-token',
      key,
      'notion:author-1:access',
    );

    expect(
      decryptNotionCredential(encrypted, key, 'notion:author-1:access'),
    ).toBe('notion-access-token');
    expect(() =>
      decryptNotionCredential(encrypted, key, 'notion:author-2:access'),
    ).toThrow('NOTION_CREDENTIAL_DECRYPT_FAILED');
  });

  it('rejects malformed encryption keys', () => {
    expect(() =>
      encryptNotionCredential('secret', 'not-a-key', 'notion:author:access'),
    ).toThrow('NOTION_CREDENTIAL_ENCRYPTION_NOT_CONFIGURED');
  });
});
