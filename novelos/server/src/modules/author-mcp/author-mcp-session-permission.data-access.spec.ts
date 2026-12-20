import { createHash } from 'node:crypto';
import { AuthorMcpSessionPermissionDataAccess } from '@server/root/modules/author-mcp/author-mcp-session-permission.data-access';

describe('AuthorMcpSessionPermissionDataAccess', () => {
  it('reads only live session grants for the current conversation scope', async () => {
    const chain: Record<string, jest.Mock> = {};
    for (const method of ['select', 'eq', 'is', 'gt']) {
      chain[method] = jest.fn().mockReturnValue(chain);
    }
    chain.in = jest.fn().mockResolvedValue({
      data: [
        {
          permission: 'review.approve',
          expires_at: '2026-10-05T00:00:00.000Z',
        },
        {
          permission: 'story.soft_delete',
          expires_at: '2026-10-05T00:00:00.000Z',
        },
      ],
      error: null,
    });
    const from = jest.fn().mockReturnValue(chain);
    const dataAccess = new AuthorMcpSessionPermissionDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.status({
        projectId: 'project-id',
        userId: 'author-id',
        oauthClientId: 'chatgpt-client',
        chatSessionId: 'anonymized-conversation-id',
      }),
    ).resolves.toEqual({
      permissions: [
        {
          permission: 'review.approve',
          expiresAt: '2026-10-05T00:00:00.000Z',
        },
        {
          permission: 'story.soft_delete',
          expiresAt: '2026-10-05T00:00:00.000Z',
        },
      ],
    });

    expect(from).toHaveBeenCalledWith('author_mcp_session_permissions');
    expect(chain.eq).toHaveBeenCalledWith('project_id', 'project-id');
    expect(chain.eq).toHaveBeenCalledWith('user_id', 'author-id');
    expect(chain.eq).toHaveBeenCalledWith('oauth_client_id', 'chatgpt-client');
    expect(chain.eq).toHaveBeenCalledWith(
      'chat_session_hash',
      createHash('sha256').update('anonymized-conversation-id').digest('hex'),
    );
    expect(chain.is).toHaveBeenCalledWith('revoked_at', null);
    expect(chain.in).toHaveBeenCalledWith('permission', [
      'review.approve',
      'review.reject',
      'story.soft_delete',
      'story.graph.reconcile',
      'workflow.rule_waiver',
    ]);
  });

  it('persists only a one-way hash of the ChatGPT conversation id', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: { granted: true, scope: 'review.approve' },
      error: null,
    });
    const dataAccess = new AuthorMcpSessionPermissionDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    await expect(
      dataAccess.grantApproval({
        projectId: 'project-id',
        userId: 'author-id',
        oauthClientId: 'chatgpt-client',
        chatSessionId: 'anonymized-conversation-id',
      }),
    ).resolves.toEqual({ granted: true, scope: 'review.approve' });

    expect(rpc).toHaveBeenCalledWith('grant_author_mcp_session_approval', {
      p_project_id: 'project-id',
      p_user_id: 'author-id',
      p_oauth_client_id: 'chatgpt-client',
      p_chat_session_hash: createHash('sha256')
        .update('anonymized-conversation-id')
        .digest('hex'),
    });
  });
});
