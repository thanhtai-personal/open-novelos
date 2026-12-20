import { PostgresService } from '@server/root/common/postgres/postgres.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';

describe('AuthRepository', () => {
  let postgres: {
    query: jest.Mock;
    transaction: jest.Mock;
  };
  let repository: AuthRepository;

  beforeEach(() => {
    postgres = {
      query: jest.fn(),
      transaction: jest.fn(),
    };
    repository = new AuthRepository(postgres as unknown as PostgresService);
  });

  it('reads landing settings from the SelfHosted business database', async () => {
    const row = {
      setting_key: 'landing',
      landing_music_url: 'https://cdn.example.test/music.mp3',
      updated_by: 'admin-1',
      updated_at: '2026-11-08T00:00:00.000Z',
    };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(repository.getLandingSettings()).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining("where setting_key = 'landing'"),
    );
  });

  it('updates landing settings and appends its audit event atomically', async () => {
    const row = {
      setting_key: 'landing',
      landing_music_url: 'https://cdn.example.test/music.mp3',
      updated_by: 'admin-1',
      updated_at: '2026-11-08T00:00:00.000Z',
    };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [row], rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.updateLandingSettings('admin-1', row.landing_music_url),
    ).resolves.toEqual(row);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('on conflict (setting_key) do update'),
      [row.landing_music_url, 'admin-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('admin.site_settings.landing_music.update'),
      ['admin-1', JSON.stringify({ musicUrlConfigured: true })],
    );
  });

  it('authenticates and marks an active admin GPT key as used atomically', async () => {
    const row = { id: 'key-1', user_id: 'admin-1' };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(
      repository.authenticateAdminGptApiKey(
        'a'.repeat(64),
        '2026-11-08T00:00:00.000Z',
      ),
    ).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining("owner.role = 'admin'"),
      ['a'.repeat(64), '2026-11-08T00:00:00.000Z'],
    );
    await expect(
      repository.authenticateAdminGptApiKey(
        'invalid',
        '2026-11-08T00:00:00.000Z',
      ),
    ).rejects.toThrow('Invalid admin GPT API key hash');
  });

  it('lists admin GPT API keys by owner and newest first', async () => {
    const rows = [{ id: 'key-1', user_id: 'admin-1' }];
    postgres.query.mockResolvedValue({ rows, rowCount: 1 });

    await expect(repository.listAdminGptApiKeys('admin-1')).resolves.toEqual(
      rows,
    );
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('where user_id = $1'),
      ['admin-1'],
    );
  });

  it('creates an admin GPT API key without storing the raw token', async () => {
    const row = {
      id: 'key-1',
      user_id: 'admin-1',
      label: 'CI key',
      token_prefix: 'novelos_admin_gpt_x…',
      expires_at: '2026-12-08T00:00:00.000Z',
      revoked_at: null,
      last_used_at: null,
      created_at: '2026-11-08T00:00:00.000Z',
    };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(
      repository.createAdminGptApiKey({
        userId: 'admin-1',
        label: 'CI key',
        tokenHash: 'b'.repeat(64),
        tokenPrefix: 'novelos_admin_gpt_x…',
        expiresAt: row.expires_at,
      }),
    ).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('insert into public.admin_gpt_api_keys'),
      [
        'admin-1',
        'CI key',
        'b'.repeat(64),
        'novelos_admin_gpt_x…',
        row.expires_at,
      ],
    );
  });

  it('revokes only an unrevoked admin GPT API key owned by the requested user', async () => {
    const row = {
      id: 'key-1',
      user_id: 'admin-1',
      revoked_at: '2026-11-08T00:00:00.000Z',
    };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(
      repository.revokeAdminGptApiKey('admin-1', 'key-1', row.revoked_at),
    ).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'where id = $1 and user_id = $2 and revoked_at is null',
      ),
      ['key-1', 'admin-1', row.revoked_at],
    );
  });

  it('counts newly created users from the SelfHosted profile store', async () => {
    postgres.query.mockResolvedValue({ rows: [{ count: 7 }], rowCount: 1 });
    const from = new Date('2026-11-01T00:00:00.000Z');
    const to = new Date('2026-11-08T00:00:00.000Z');

    await expect(repository.countUsersCreatedBetween(from, to)).resolves.toBe(
      7,
    );
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('created_at >= $1 and created_at <= $2'),
      [from.toISOString(), to.toISOString()],
    );
  });

  it('lists admin user profiles with a bounded page and total count', async () => {
    postgres.query
      .mockResolvedValueOnce({ rows: [{ count: 41 }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [{ id: 'user-1', created_at: '2026-11-08T00:00:00.000Z' }],
        rowCount: 1,
      });

    const result = await repository.listAdminUsers(2, 20);

    expect(result).toMatchObject({ total: 41, rows: [{ id: 'user-1' }] });
    expect(postgres.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('limit $1 offset $2'),
      [20, 20],
    );
    await expect(repository.listAdminUsers(0, 20)).rejects.toThrow(
      'Invalid user-list page',
    );
    await expect(repository.listAdminUsers(1, 201)).rejects.toThrow(
      'Invalid user-list page size',
    );
  });

  it('returns only active author profiles and supports empty profile batches', async () => {
    postgres.query
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'author-1',
            email: null,
            display_name: 'Author',
            role: 'editor',
          },
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    await expect(repository.listActiveAuthors()).resolves.toHaveLength(1);
    expect(postgres.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        "role in ('editor', 'admin') and status = 'active'",
      ),
    );
    await expect(repository.listUserProfileSummaries([])).resolves.toEqual([]);
    expect(postgres.query).toHaveBeenCalledTimes(1);
  });

  it('looks up test accounts with a whitelisted identifier column', async () => {
    postgres.query.mockResolvedValue({
      rows: [{ id: 'user-1', email: 'author@example.com' }],
      rowCount: 1,
    });

    const result = await repository.findTestAccount('reviewer', 'username');

    expect(result).toEqual({
      id: 'user-1',
      email: 'author@example.com',
    });
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('where username = $1 and is_test_account = true'),
      ['reviewer'],
    );
  });

  it('uses one atomic upsert for login attempt counters', async () => {
    postgres.query.mockResolvedValue({ rows: [{ attempts: 3 }], rowCount: 1 });

    const allowed = await repository.consumeLoginAttempt(
      'a'.repeat(64),
      5,
      900,
    );

    expect(allowed).toBe(true);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('on conflict (key_hash) do update'),
      ['a'.repeat(64), 900],
    );
  });

  it('rejects invalid login rate-limit inputs before querying PostgreSQL', async () => {
    await expect(
      repository.consumeLoginAttempt('not-a-hash', 5, 900),
    ).rejects.toThrow('Invalid login attempt key hash');
    await expect(
      repository.consumeLoginAttempt('a'.repeat(64), 0, 900),
    ).rejects.toThrow('Invalid login attempt limit');
    expect(postgres.query).not.toHaveBeenCalled();
  });

  it('records login timestamp and event in one transaction', async () => {
    const client = { query: jest.fn().mockResolvedValue({ rowCount: 1 }) };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await repository.recordLoginEvent(
      'user-1',
      '192.0.2.1',
      'NovelOS test client',
    );

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('last_login_at = now()'),
      ['user-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('insert into public.app_user_login_events'),
      ['user-1', '192.0.2.1', 'NovelOS test client'],
    );
  });

  it('bootstraps an Auth-linked profile without cross-database foreign keys', async () => {
    const profile = {
      id: 'user-1',
      email: 'author@example.com',
      username: null,
      is_test_account: false,
      role: 'reader',
      status: 'active',
      display_name: null,
      avatar_url: null,
      registration_site: 'novelos',
      vietnamese_author_conversation_enabled: null,
    };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [profile], rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    const result = await repository.bootstrapAppUser(
      'user-1',
      'author@example.com',
      'novelos',
    );

    expect(result).toEqual(profile);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'insert into public.app_users as current_user_profile',
      ),
      ['user-1', 'author@example.com', 'novelos'],
    );
  });

  it('updates account status in SelfHosted and returns the persisted state', async () => {
    const row = {
      id: 'user-1',
      email: 'author@example.com',
      status: 'locked',
      status_reason: 'policy',
      status_updated_at: '2026-11-08T00:00:00.000Z',
    };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [row], rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.updateUserStatus('user-1', 'locked', 'policy', 'admin-1'),
    ).resolves.toEqual(row);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('status = $2'),
      ['user-1', 'locked', 'policy'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('insert into public.audit_logs'),
      ['admin-1', 'user-1', expect.any(String)],
    );
  });

  it('reviews author access requests and changes the role in one transaction', async () => {
    const requestRow = {
      id: 'request-1',
      user_id: 'user-2',
      requested_role: 'editor',
      status: 'PENDING',
      requested_at: '2026-11-08T00:00:00.000Z',
      reviewed_by: 'admin-1',
      reviewed_at: '2026-11-08T00:01:00.000Z',
      review_note: null,
    };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'request-1',
              user_id: 'user-2',
              requested_role: 'editor',
              status: 'PENDING',
              requested_at: requestRow.requested_at,
              reviewed_by: null,
              reviewed_at: null,
              review_note: null,
            },
          ],
          rowCount: 1,
        })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [requestRow], rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.reviewAuthorAccessRequest(
        'request-1',
        'admin-1',
        'APPROVED',
        'approved',
      ),
    ).resolves.toEqual(requestRow);

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("role = 'admin' and status = 'active'"),
      ['admin-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("set role = case when role = 'admin'"),
      ['user-2'],
    );
  });

  it('does not change the user role when an author request is rejected', async () => {
    const pending = {
      id: 'request-2',
      user_id: 'user-2',
      requested_role: 'editor',
      status: 'PENDING',
      requested_at: '2026-11-08T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
      review_note: null,
    };
    const rejected = { ...pending, status: 'REJECTED', reviewed_by: 'admin-1' };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rows: [pending], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [rejected], rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await repository.reviewAuthorAccessRequest(
      'request-2',
      'admin-1',
      'REJECTED',
      null,
    );

    expect(client.query).toHaveBeenCalledTimes(4);
    expect(client.query).toHaveBeenLastCalledWith(
      expect.stringContaining('insert into public.audit_logs'),
      ['admin-1', 'request-2', expect.any(String)],
    );
  });

  it('writes Story GPT audit metadata and receipt fields to SelfHosted', async () => {
    postgres.query.mockResolvedValue({ rows: [], rowCount: 1 });
    const payload = {
      chatSessionHash: 'session-hash',
      oauthClientId: 'client-id',
    };

    await repository.recordAuditLog(
      null,
      'story.gpt.document.read',
      'story_gpt',
      null,
      payload,
      {
        projectId: 'project-1',
        actorType: 'GPT',
        actorExternalId: 'ltthiendao',
        storyTargetType: 'DOCUMENT',
        storyTargetId: 'document-1',
        payloadJson: payload,
      },
    );

    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('story_target_type, story_target_id,'),
      [
        null,
        'story.gpt.document.read',
        'story_gpt',
        null,
        JSON.stringify(payload),
        'project-1',
        'GPT',
        'ltthiendao',
        'DOCUMENT',
        'document-1',
        JSON.stringify(payload),
      ],
    );
  });

  it('loads Story GPT read receipts using the same session and OAuth client scope', async () => {
    postgres.query.mockResolvedValue({
      rows: [
        { action: 'story.gpt.document.read', story_target_type: 'DOCUMENT' },
      ],
      rowCount: 1,
    });

    await expect(
      repository.listStoryGptReadReceipts(
        'project-1',
        'session-hash',
        'client-id',
      ),
    ).resolves.toHaveLength(1);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('payload_json @> jsonb_build_object'),
      [
        'project-1',
        ['story.gpt.document.read', 'story.gpt.entity.read'],
        'session-hash',
        'client-id',
      ],
    );
  });

  it('pages audit logs with an independent total count', async () => {
    postgres.query
      .mockResolvedValueOnce({ rows: [{ count: 32 }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: 'audit-1' }], rowCount: 1 });

    await expect(repository.listAuditLogsPage(2, 10)).resolves.toMatchObject({
      total: 32,
      rows: [{ id: 'audit-1' }],
    });
    expect(postgres.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('limit $1 offset $2'),
      [10, 10],
    );
  });

  it('uses the pending-request partial unique index to make access requests idempotent', async () => {
    postgres.query.mockResolvedValue({ rows: [], rowCount: 0 });

    await repository.requestAuthorAccess('user-1');

    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        "on conflict (user_id) where status = 'PENDING' do nothing",
      ),
      ['user-1'],
    );
  });

  it('creates a SelfHosted workspace owner transfer request after locked ownership and eligibility checks', async () => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({
          rows: [{ owner_user_id: 'owner-1' }],
          rowCount: 1,
        })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await repository.createWorkspaceOwnerTransferRequest({
      projectId: 'project-1',
      currentOwnerUserId: 'owner-1',
      requestedOwnerUserId: 'owner-2',
      requestedByUserId: 'admin-1',
    });

    expect(client.query).toHaveBeenCalledTimes(4);
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('from public.projects where id = $1 for update'),
      ['project-1'],
    );
    expect(client.query).toHaveBeenLastCalledWith(
      expect.stringContaining(
        'insert into public.workspace_owner_transfer_requests',
      ),
      ['project-1', 'owner-1', 'owner-2', 'admin-1'],
    );
  });

  it('lists SelfHosted owner transfer requests with project and requested-owner labels', async () => {
    const rows = [
      {
        id: 'transfer-1',
        project_id: 'project-1',
        current_owner_user_id: 'owner-1',
        requested_owner_user_id: 'owner-2',
        requested_by_user_id: 'admin-1',
        status: 'PENDING',
        project_name: 'Story',
        requested_owner_display_name: 'Author Two',
      },
    ];
    postgres.query.mockResolvedValue({ rows, rowCount: 1 });

    await expect(
      repository.listWorkspaceOwnerTransferRequests({
        currentOwnerUserId: 'owner-1',
        pendingOnly: true,
      }),
    ).resolves.toEqual(rows);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('request.current_owner_user_id = $1'),
      ['owner-1'],
    );
  });

  it('decides a SelfHosted owner transfer atomically and records the audit event', async () => {
    const transfer = {
      id: 'transfer-1',
      project_id: 'project-1',
      current_owner_user_id: 'owner-1',
      requested_owner_user_id: 'owner-2',
      status: 'PENDING',
    };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [transfer], rowCount: 1 })
        .mockResolvedValueOnce({
          rows: [{ owner_user_id: 'owner-1' }],
          rowCount: 1,
        })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await repository.decideWorkspaceOwnerTransferRequest(
      'transfer-1',
      'owner-1',
      'APPROVE',
    );

    expect(client.query).toHaveBeenCalledTimes(6);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'from public.workspace_owner_transfer_requests where id = $1 for update',
      ),
      ['transfer-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('set status = $2, decided_at = now()'),
      ['transfer-1', 'APPROVED'],
    );
    expect(client.query).toHaveBeenLastCalledWith(
      expect.stringContaining('insert into public.audit_logs'),
      [
        'owner-1',
        'workspace.owner_transfer.approve',
        'project-1',
        JSON.stringify({
          requestId: 'transfer-1',
          previousOwnerUserId: 'owner-1',
          nextOwnerUserId: 'owner-2',
        }),
      ],
    );
  });

  it('rejects a workspace transfer when the current owner no longer matches', async () => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'transfer-1',
              project_id: 'project-1',
              current_owner_user_id: 'owner-1',
              requested_owner_user_id: 'owner-2',
              status: 'PENDING',
            },
          ],
          rowCount: 1,
        })
        .mockResolvedValueOnce({
          rows: [{ owner_user_id: 'owner-3' }],
          rowCount: 1,
        }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.decideWorkspaceOwnerTransferRequest(
        'transfer-1',
        'owner-1',
        'APPROVE',
      ),
    ).rejects.toThrow('WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED');
    expect(client.query).toHaveBeenCalledTimes(2);
  });

  it('issues the next SelfHosted knowledge version under a project row lock', async () => {
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [{ active_knowledge_version: 7 }],
          rowCount: 1,
        })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValueOnce({ rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.issueStoryKnowledgeVersion(
        'project-1',
        'author approved outline',
      ),
    ).resolves.toBe(8);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('from public.projects where id = $1 for update'),
      ['project-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('insert into public.knowledge_versions'),
      ['project-1', 8, 'author approved outline'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining(
        'update public.projects set active_knowledge_version = $2',
      ),
      ['project-1', 8],
    );
  });

  it('does not issue a knowledge version for a missing project', async () => {
    const client = {
      query: jest.fn().mockResolvedValueOnce({ rows: [], rowCount: 0 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.issueStoryKnowledgeVersion('missing-project', 'test'),
    ).rejects.toThrow('PROJECT_NOT_FOUND');
    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it('lists SelfHosted projects with owner summaries and owner scoping', async () => {
    const rows = [
      {
        id: 'project-1',
        owner_user_id: 'owner-1',
        active_knowledge_version: 2,
        sync_revision: 3,
      },
    ];
    postgres.query.mockResolvedValue({ rows, rowCount: 1 });

    await expect(
      repository.listWorkspaceProjects('owner-1', false),
    ).resolves.toEqual(rows);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('where project.owner_user_id = $1'),
      ['owner-1'],
    );
  });

  it('resolves a SelfHosted project by id or sync id with owner filter', async () => {
    postgres.query.mockResolvedValue({
      rows: [{ id: 'project-1' }],
      rowCount: 1,
    });

    await repository.findWorkspaceProjectsByRef({
      projectRef: 'cc8e9c26-98bd-57a8-bb12-36e79b5fc27b',
      ownerUserId: 'owner-1',
    });
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        '(project.id = $1::uuid or project.sync_id = $1::uuid)',
      ),
      ['cc8e9c26-98bd-57a8-bb12-36e79b5fc27b', 'owner-1'],
    );
  });

  it('creates a SelfHosted workspace with optional stable sync id', async () => {
    const row = { id: 'project-1', slug: 'story', owner_user_id: 'owner-1' };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(
      repository.createWorkspaceProject({
        ownerUserId: 'owner-1',
        name: 'Story',
        slug: 'story',
        syncId: 'bc97ded1-f038-532e-af8c-8c71f6170ceb',
      }),
    ).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('coalesce($4::uuid, gen_random_uuid())'),
      ['owner-1', 'Story', 'story', 'bc97ded1-f038-532e-af8c-8c71f6170ceb'],
    );
  });

  it('claims an ownerless legacy project under a row lock', async () => {
    const project = { id: 'project-1', owner_user_id: null, slug: 'legacy' };
    const claimed = { ...project, owner_user_id: 'owner-1' };
    const client = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [project], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [claimed], rowCount: 1 }),
    };
    postgres.transaction.mockImplementation(
      (work: (connection: typeof client) => Promise<unknown>) => work(client),
    );

    await expect(
      repository.claimLegacyWorkspaceProject('owner-1', 'legacy'),
    ).resolves.toEqual(claimed);
    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'where owner_user_id is null and slug = $1 limit 2 for update',
      ),
      ['legacy'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('where id = $1 and owner_user_id is null'),
      ['project-1', 'owner-1'],
    );
  });

  it('claims a GPT project idempotency key and returns the existing response on retry', async () => {
    postgres.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [{ operation: 'draft', response_json: { ok: true } }],
        rowCount: 1,
      });

    await expect(
      repository.claimProjectIdempotency('project-1', 'key-1', 'draft'),
    ).resolves.toEqual({
      claimed: false,
      response: { ok: true },
    });
    expect(postgres.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'on conflict (project_id, idempotency_key) do nothing returning id',
      ),
      ['project-1', 'key-1', 'draft'],
    );
  });

  it('rejects reusing a GPT idempotency key for a different operation', async () => {
    postgres.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({
        rows: [{ operation: 'publish', response_json: null }],
        rowCount: 1,
      });

    await expect(
      repository.claimProjectIdempotency('project-1', 'key-1', 'draft'),
    ).rejects.toThrow('IDEMPOTENCY_OPERATION_MISMATCH');
  });

  it('loads SelfHosted project ownership and display summaries', async () => {
    const project = {
      id: 'project-1',
      owner_user_id: 'owner-1',
      slug: 'story',
      name: 'Story',
    };
    postgres.query.mockResolvedValueOnce({ rows: [project], rowCount: 1 });
    await expect(repository.getProjectOwner('project-1')).resolves.toEqual(
      project,
    );
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'select id, owner_user_id, slug, name from public.projects',
      ),
      ['project-1'],
    );

    postgres.query.mockResolvedValueOnce({ rows: [project], rowCount: 1 });
    await expect(
      repository.listProjectSummariesByIds(['project-1']),
    ).resolves.toEqual([project]);
  });

  it('reads and updates the AI supporter learning preference on the project row', async () => {
    const preference = {
      ai_supporter_learning_enabled: false,
      ai_supporter_learning_updated_at: '2026-11-08T00:00:00.000Z',
    };
    postgres.query
      .mockResolvedValueOnce({ rows: [preference], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [preference], rowCount: 1 });

    await expect(
      repository.getProjectLearningPreference('project-1'),
    ).resolves.toEqual(preference);
    await expect(
      repository.setProjectLearningPreference(
        'project-1',
        false,
        preference.ai_supporter_learning_updated_at,
      ),
    ).resolves.toEqual(preference);
    expect(postgres.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(
        'update public.projects set ai_supporter_learning_enabled = $2',
      ),
      ['project-1', false, preference.ai_supporter_learning_updated_at],
    );
  });

  it('lists configured AI provider credentials for a SelfHosted project', async () => {
    postgres.query.mockResolvedValue({
      rows: [{ provider: 'openai' }, { provider: 'anthropic' }],
      rowCount: 2,
    });
    await expect(
      repository.listAiProjectCredentialProviders('project-1'),
    ).resolves.toEqual(['openai', 'anthropic']);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'from public.ai_project_credentials where project_id = $1',
      ),
      ['project-1'],
    );
  });

  it('upserts encrypted AI project credential material without plaintext secrets', async () => {
    postgres.query.mockResolvedValue({ rows: [], rowCount: 1 });
    const input = {
      projectId: 'project-1',
      provider: 'openai' as const,
      ciphertext: 'ciphertext',
      nonce: 'nonce',
      authTag: 'tag',
      keyVersion: 1,
      updatedByUserId: 'owner-1',
      updatedAt: '2026-11-08T00:00:00.000Z',
    };
    await repository.upsertAiProjectCredential(input);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('on conflict (project_id, provider) do update'),
      [
        'project-1',
        'openai',
        'ciphertext',
        'nonce',
        'tag',
        1,
        'owner-1',
        input.updatedAt,
      ],
    );
  });

  it('deletes and reads an encrypted AI project credential by provider', async () => {
    postgres.query
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [
          {
            project_id: 'project-1',
            provider: 'anthropic',
            ciphertext: 'ciphertext',
            nonce: 'nonce',
            auth_tag: 'tag',
            key_version: 1,
          },
        ],
        rowCount: 1,
      });
    await expect(
      repository.deleteAiProjectCredential('project-1', 'anthropic'),
    ).resolves.toBe(true);
    await expect(
      repository.getAiProjectCredential('project-1', 'anthropic'),
    ).resolves.toMatchObject({
      provider: 'anthropic',
      ciphertext: 'ciphertext',
    });
  });

  it('authenticates an active project-scoped Publisher credential and updates usage atomically', async () => {
    const row = {
      id: 'credential-1',
      user_id: 'owner-1',
      project_id: 'project-1',
      open_id: 'oid_1234567890123456',
    };
    postgres.query.mockResolvedValue({ rows: [row], rowCount: 1 });

    await expect(
      repository.authenticatePublisherCredential(
        'a'.repeat(64),
        '2026-11-09T00:00:00.000Z',
      ),
    ).resolves.toEqual(row);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'update public.gpt_access_credentials as credential',
      ),
      ['a'.repeat(64), '2026-11-09T00:00:00.000Z'],
    );
    const sql = postgres.query.mock.calls.at(-1)?.[0] as string;
    expect(sql).toContain("owner.role in ('editor', 'admin')");
    expect(sql).toContain("owner.status = 'active'");
    expect(sql).toContain('credential.project_id is not null');
  });

  it('rejects malformed Publisher credential hashes before querying', async () => {
    await expect(
      repository.authenticatePublisherCredential(
        'not-a-hash',
        '2026-11-09T00:00:00.000Z',
      ),
    ).rejects.toThrow('Invalid publisher credential hash');
    expect(postgres.query).not.toHaveBeenCalled();
  });

  it('revokes active Publisher credentials for a downgraded user', async () => {
    postgres.query.mockResolvedValue({ rows: [], rowCount: 3 });
    await expect(
      repository.revokePublisherCredentialsForUser(
        'owner-1',
        '2026-11-09T00:00:00.000Z',
      ),
    ).resolves.toBe(3);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining('where user_id = $1 and revoked_at is null'),
      ['owner-1', '2026-11-09T00:00:00.000Z'],
    );
  });

  it('returns only non-secret Publisher credential metadata for skill attribution', async () => {
    const summary = {
      id: 'credential-1',
      label: 'Studio',
      open_id: 'oid_1234567890123456',
      token_prefix: 'novelos_gpt_',
    };
    postgres.query.mockResolvedValue({ rows: [summary], rowCount: 1 });
    await expect(
      repository.getPublisherCredentialSummary('credential-1'),
    ).resolves.toEqual(summary);
    expect(postgres.query).toHaveBeenCalledWith(
      expect.stringContaining(
        'select id, label, open_id, token_prefix from public.gpt_access_credentials',
      ),
      ['credential-1'],
    );
  });
});
