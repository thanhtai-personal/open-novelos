import { OAuthAuthorizationService } from '@server/root/modules/auth/oauth-authorization.service';

describe('OAuthAuthorizationService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('requires an author and forwards consent with the current NovelOS token', async () => {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
    };
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authorization_id: 'authorization-id',
            redirect_uri:
              'https://chatgpt.com/connector_platform_oauth_redirect',
            client: {
              id: 'client-id',
              name: 'ChatGPT',
              uri: 'https://chatgpt.com',
              logo_uri: '',
            },
            user: { id: 'author', email: 'author@example.com' },
            scope: 'openid email profile',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            redirect_url:
              'https://chatgpt.com/connector_platform_oauth_redirect?code=code',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    const service = new OAuthAuthorizationService(
      {
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
      } as never,
      auth as never,
    );
    const request = {
      headers: { authorization: 'Bearer author-access-token' },
    } as never;

    await expect(
      service.decide(request, 'authorization-id', 'approve'),
    ).resolves.toEqual({
      redirect_url:
        'https://chatgpt.com/connector_platform_oauth_redirect?code=code',
    });

    expect(auth.requireAuthor).toHaveBeenCalledWith(request);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://project.supabase.co/auth/v1/oauth/authorizations/authorization-id/consent',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ action: 'approve' }),
        headers: {
          apikey: 'anon-key',
          Authorization: 'Bearer author-access-token',
          'Content-Type': 'application/json',
        },
      }),
    );
  });

  it('refuses consent for dynamically registered clients with untrusted redirects', async () => {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
    };
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          authorization_id: 'authorization-id',
          redirect_uri: 'https://attacker.example/callback',
          client: {
            id: 'client-id',
            name: 'Fake ChatGPT',
            uri: 'https://attacker.example',
            logo_uri: '',
          },
          user: { id: 'author', email: 'author@example.com' },
          scope: 'openid email profile',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const service = new OAuthAuthorizationService(
      {
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
        mcpOAuthAllowedRedirectHosts: ['chatgpt.com', 'openai.com'],
      } as never,
      auth as never,
    );

    await expect(
      service.details(
        { headers: { authorization: 'Bearer author-access-token' } } as never,
        'authorization-id',
      ),
    ).rejects.toThrow('OAUTH_CLIENT_REDIRECT_NOT_ALLOWED');
  });

  it.each([
    'https://grok.com/connectors-oauth-exchange-code/',
    'https://console.x.ai/connectors-oauth-exchange-code/',
  ])(
    'accepts a Grok callback on the configured allowlist: %s',
    async (redirectUri) => {
      const auth = {
        requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
      };
      jest.spyOn(global, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            redirect_uri: redirectUri,
            client: {
              id: 'grok-client',
              name: 'Grok',
              uri: 'https://grok.com',
            },
            user: { id: 'author', email: 'author@example.com' },
            scope: 'openid email profile',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      const service = new OAuthAuthorizationService(
        {
          supabaseUrl: 'https://project.supabase.co',
          supabaseAnonKey: 'anon-key',
          mcpOAuthAllowedRedirectHosts: [
            'chatgpt.com',
            'openai.com',
            'grok.com',
            'console.x.ai',
          ],
        } as never,
        auth as never,
      );
      await expect(
        service.details(
          { headers: { authorization: 'Bearer author-token' } } as never,
          'authorization-id',
        ),
      ).resolves.toMatchObject({ redirect_uri: redirectUri });
    },
  );

  it.each([
    'https://claude.ai/api/mcp/auth_callback',
    'https://claude.com/api/mcp/auth_callback',
  ])(
    'accepts a Claude callback on the configured allowlist: %s',
    async (redirectUri) => {
      const auth = {
        requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
      };
      jest.spyOn(global, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            redirect_uri: redirectUri,
            client: { id: 'claude-client', name: 'Claude' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      const service = new OAuthAuthorizationService(
        {
          supabaseUrl: 'https://project.supabase.co',
          supabaseAnonKey: 'anon-key',
          mcpOAuthAllowedRedirectHosts: ['claude.ai', 'claude.com'],
        } as never,
        auth as never,
      );
      await expect(
        service.details(
          { headers: { authorization: 'Bearer author-token' } } as never,
          'authorization-id',
        ),
      ).resolves.toMatchObject({ redirect_uri: redirectUri });
    },
  );

  it('rejects lookalike Grok callback hosts', async () => {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
    };
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          redirect_uri: 'https://grok.com.attacker.example/callback',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const service = new OAuthAuthorizationService(
      {
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
        mcpOAuthAllowedRedirectHosts: ['grok.com', 'console.x.ai'],
      } as never,
      auth as never,
    );
    await expect(
      service.details(
        { headers: { authorization: 'Bearer author-token' } } as never,
        'authorization-id',
      ),
    ).rejects.toThrow('OAUTH_CLIENT_REDIRECT_NOT_ALLOWED');
  });

  it('lists and revokes the current author OAuth grants', async () => {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
    };
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              client: {
                id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
                name: 'ChatGPT',
                uri: 'https://chatgpt.com',
              },
              scopes: ['openid', 'email', 'profile'],
              granted_at: '2026-09-23T00:00:00.000Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const service = new OAuthAuthorizationService(
      {
        supabaseUrl: 'https://project.supabase.co',
        supabaseAnonKey: 'anon-key',
      } as never,
      auth as never,
    );
    const request = {
      headers: { authorization: 'Bearer author-access-token' },
    } as never;

    await expect(service.listGrants(request)).resolves.toHaveLength(1);
    await expect(
      service.revokeGrant(request, 'd0ad992f-0699-5ca5-8576-82b777d32583'),
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://project.supabase.co/auth/v1/user/oauth/grants',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://project.supabase.co/auth/v1/user/oauth/grants?client_id=d0ad992f-0699-5ca5-8576-82b777d32583',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
