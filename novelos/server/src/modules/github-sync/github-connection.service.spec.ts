import { randomBytes } from 'node:crypto';
import { GithubConnectionService } from '@server/root/modules/github-sync/github-connection.service';
import { encryptGithubCredential } from '@server/root/modules/github-sync/github-credential-crypto.util';

describe('GithubConnectionService', () => {
  it('refreshes and rotates an expired GitHub App user token server-side', async () => {
    const key = randomBytes(32).toString('base64');
    const access = encryptGithubCredential(
      'expired-access',
      key,
      'github:author-id:access',
    );
    const refresh = encryptGithubCredential(
      'refresh-token',
      key,
      'github:author-id:refresh',
    );
    const data = {
      getConnection: jest.fn().mockResolvedValue({
        user_id: 'author-id',
        github_user_id: 42,
        github_login: 'author',
        access_token_ciphertext: access.ciphertext,
        access_token_nonce: access.nonce,
        access_token_auth_tag: access.authTag,
        refresh_token_ciphertext: refresh.ciphertext,
        refresh_token_nonce: refresh.nonce,
        refresh_token_auth_tag: refresh.authTag,
        key_version: 1,
        access_token_expires_at: new Date(Date.now() - 60_000).toISOString(),
        refresh_token_expires_at: new Date(Date.now() + 60_000).toISOString(),
        scopes: [],
        updated_at: new Date().toISOString(),
      }),
      saveConnection: jest.fn().mockResolvedValue(undefined),
    };
    const github = {
      refreshAccessToken: jest.fn().mockResolvedValue({
        accessToken: 'rotated-access',
        refreshToken: 'rotated-refresh',
        accessTokenExpiresIn: 28_800,
        refreshTokenExpiresIn: 15_552_000,
        scopes: [],
      }),
    };
    const service = new GithubConnectionService(
      {} as never,
      { githubCredentialsEncryptionKey: key } as never,
      data as never,
      github as never,
    );

    await expect(service.getAccessToken('author-id')).resolves.toBe(
      'rotated-access',
    );
    expect(github.refreshAccessToken).toHaveBeenCalledWith('refresh-token');
    expect(data.saveConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'author-id',
        githubLogin: 'author',
      }),
    );
    expect(JSON.stringify(data.saveConnection.mock.calls)).not.toContain(
      'rotated-access',
    );
  });
});
