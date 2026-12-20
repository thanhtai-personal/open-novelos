import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';
import { authenticatedOAuthTokenSessionId } from '@server/root/modules/author-mcp/author-mcp-chat-session';

describe('ChatGPT author permissions without Author Hub or openai/session metadata', () => {
  const oauthClientId = 'authenticated-chatgpt-client';
  const tokenSessionId = authenticatedOAuthTokenSessionId(
    'verified-access-token',
  );
  const projectId = 'author-project';
  const author = { id: 'author-id', role: 'author' } as never;

  async function withTools(
    run: jest.Mock,
    test: (client: Client) => Promise<void>,
  ): Promise<void> {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://novelos.example.test' } as never,
      {} as never,
      { run } as never,
      {} as never,
      {} as never,
    );
    const server = service.createServer(author, oauthClientId, tokenSessionId);
    const client = new Client({
      name: 'missing-meta-regression',
      version: '1.0.0',
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    try {
      await test(client);
    } finally {
      await client.close();
      await server.close();
    }
  }

  it('grants approval and soft-delete separately from a conversation with no UI metadata', async () => {
    const run = jest.fn().mockResolvedValue({ granted: true });
    await withTools(run, async (client) => {
      const approval = await client.callTool({
        name: 'grant_review_approval_permission',
        arguments: { projectId, permission: 'review.approve' },
      });
      expect(approval.structuredContent).toMatchObject({ granted: true });

      const deletion = await client.callTool({
        name: 'grant_author_action_permission',
        arguments: { projectId, permission: 'story.soft_delete' },
      });
      expect(deletion.structuredContent).toMatchObject({ granted: true });
    });

    expect(run).toHaveBeenCalledTimes(2);
    const calls = run.mock.calls as Array<[unknown, unknown]>;
    expect(calls.map(([, input]) => input)).toEqual([
      expect.objectContaining({
        operation: 'workflowPermission',
        projectId,
        payload: { action: 'requestApproval', permission: 'review.approve' },
        session: { oauthClientId, chatSessionId: tokenSessionId },
        approvalGrantConfirmed: true,
      }),
      expect.objectContaining({
        operation: 'workflowPermission',
        projectId,
        payload: {
          action: 'requestActionPermission',
          permission: 'story.soft_delete',
        },
        session: { oauthClientId, chatSessionId: tokenSessionId },
        approvalGrantConfirmed: true,
      }),
    ]);
  });

  it('uses the same verified-token session for direct approve and soft-delete tools', async () => {
    const run = jest.fn().mockResolvedValue({ status: 'OK' });
    await withTools(run, async (client) => {
      await client.callTool({
        name: 'approveReview',
        arguments: {
          projectId,
          payload: {
            reviewId: 'e7c71278-af15-56f5-be62-a5756e84bd0d',
            expectedBaseVersionId: 'ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9',
          },
        },
      });
      await client.callTool({
        name: 'softDeleteStoryRecord',
        arguments: {
          projectId,
          payload: {
            targetType: 'DOCUMENT',
            targetId: 'e7c71278-af15-56f5-be62-a5756e84bd0d',
            reason: 'Author explicitly requested recoverable soft delete.',
          },
        },
      });
    });

    expect(run).toHaveBeenCalledTimes(2);
    const calls = run.mock.calls as Array<[unknown, unknown]>;
    expect(calls.map(([, input]) => input)).toEqual([
      expect.objectContaining({
        operation: 'workflowPermission',
        projectId,
        payload: expect.objectContaining({ action: 'approveReview' }) as {
          action: string;
        },
        session: { oauthClientId, chatSessionId: tokenSessionId },
      }),
      expect.objectContaining({
        operation: 'softDeleteStoryRecord',
        projectId,
        session: { oauthClientId, chatSessionId: tokenSessionId },
      }),
    ]);
  });

  it('prefers an explicit host conversation over the token-scoped fallback', async () => {
    const run = jest.fn().mockResolvedValue({ granted: true });
    await withTools(run, async (client) => {
      await client.callTool({
        name: 'grant_author_action_permission',
        arguments: { projectId, permission: 'story.soft_delete' },
        _meta: { 'openai/session': 'explicit-conversation' },
      });
    });
    expect(run).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        session: { oauthClientId, chatSessionId: 'explicit-conversation' },
      }),
    );
  });

  it('reads Author Hub grants for the exact authenticated conversation and project', async () => {
    const run = jest.fn().mockResolvedValue({
      permissions: [
        { permission: 'review.approve', expiresAt: '2026-10-19T00:00:00.000Z' },
        { permission: 'review.reject', expiresAt: '2026-10-19T00:00:00.000Z' },
        {
          permission: 'story.soft_delete',
          expiresAt: '2026-10-19T00:00:00.000Z',
        },
      ],
    });
    await withTools(run, async (client) => {
      const result = await client.callTool({
        name: 'get_author_hub_permission_status',
        arguments: { projectId },
        _meta: { 'openai/session': 'current-conversation' },
      });
      const content = result.structuredContent as {
        permissions: Array<{ permission: string }>;
      };
      expect(content.permissions.map((grant) => grant.permission)).toEqual([
        'review.approve',
        'story.soft_delete',
      ]);
    });
    expect(run).toHaveBeenCalledWith(author, {
      operation: 'workflowPermission',
      projectId,
      payload: { action: 'getPermissionStatus' },
      session: { oauthClientId, chatSessionId: 'current-conversation' },
    });
  });
});
