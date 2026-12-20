import { randomUUID } from 'node:crypto';
import { QueryResultRow } from 'pg';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';

const describeIntegration = process.env.SELFHOSTED_DATABASE_URL
  ? describe
  : describe.skip;

describeIntegration('PostgresService integration', () => {
  let service: PostgresService;

  beforeAll(async () => {
    if (!process.env.SELFHOSTED_DATABASE_URL) {
      throw new Error(
        'SELFHOSTED_DATABASE_URL is required for PostgreSQL integration tests',
      );
    }
    service = new PostgresService(new AppConfigService());
    await service.onModuleInit();
  });

  afterAll(async () => {
    if (service) await service.onModuleDestroy();
  });

  it('connects to PostgreSQL and executes parameterized queries', async () => {
    const result = await service.query<QueryResultRow & { value: number }>(
      'SELECT $1::integer AS value',
      [17],
    );

    expect(result.rows[0].value).toBe(17);
  });

  it('has only the intended landing-settings and audit table grants', async () => {
    const result = await service.query<
      QueryResultRow & {
        can_read_settings: boolean;
        can_write_settings: boolean;
        can_delete_settings: boolean;
        can_read_audit: boolean;
        can_insert_audit: boolean;
        can_update_audit: boolean;
        can_read_admin_gpt_keys: boolean;
        can_write_admin_gpt_keys: boolean;
        can_delete_admin_gpt_keys: boolean;
        can_read_projects: boolean;
        can_write_projects: boolean;
        can_delete_projects: boolean;
        can_read_knowledge_versions: boolean;
        can_insert_knowledge_versions: boolean;
        can_update_knowledge_versions: boolean;
        can_read_idempotency: boolean;
        can_write_idempotency: boolean;
        can_read_owner_transfers: boolean;
        can_write_owner_transfers: boolean;
        can_delete_owner_transfers: boolean;
        can_read_ai_project_credentials: boolean;
        can_write_ai_project_credentials: boolean;
        can_delete_ai_project_credentials: boolean;
        can_create_in_public: boolean;
      }
    >(
      `select
         has_table_privilege(current_user, 'public.site_settings', 'SELECT') as can_read_settings,
         has_table_privilege(current_user, 'public.site_settings', 'INSERT,UPDATE') as can_write_settings,
         has_table_privilege(current_user, 'public.site_settings', 'DELETE') as can_delete_settings,
         has_table_privilege(current_user, 'public.audit_logs', 'SELECT') as can_read_audit,
         has_table_privilege(current_user, 'public.audit_logs', 'INSERT') as can_insert_audit,
         has_table_privilege(current_user, 'public.audit_logs', 'UPDATE') as can_update_audit,
         has_table_privilege(current_user, 'public.admin_gpt_api_keys', 'SELECT') as can_read_admin_gpt_keys,
         has_table_privilege(current_user, 'public.admin_gpt_api_keys', 'INSERT,UPDATE') as can_write_admin_gpt_keys,
         has_table_privilege(current_user, 'public.admin_gpt_api_keys', 'DELETE') as can_delete_admin_gpt_keys,
         has_table_privilege(current_user, 'public.projects', 'SELECT') as can_read_projects,
         has_table_privilege(current_user, 'public.projects', 'INSERT,UPDATE') as can_write_projects,
         has_table_privilege(current_user, 'public.projects', 'DELETE') as can_delete_projects,
         has_table_privilege(current_user, 'public.knowledge_versions', 'SELECT') as can_read_knowledge_versions,
         has_table_privilege(current_user, 'public.knowledge_versions', 'INSERT') as can_insert_knowledge_versions,
         has_table_privilege(current_user, 'public.knowledge_versions', 'UPDATE') as can_update_knowledge_versions,
         has_table_privilege(current_user, 'public.gpt_action_idempotency', 'SELECT') as can_read_idempotency,
         has_table_privilege(current_user, 'public.gpt_action_idempotency', 'INSERT,UPDATE,DELETE') as can_write_idempotency,
         has_table_privilege(current_user, 'public.workspace_owner_transfer_requests', 'SELECT') as can_read_owner_transfers,
         has_table_privilege(current_user, 'public.workspace_owner_transfer_requests', 'INSERT,UPDATE') as can_write_owner_transfers,
         has_table_privilege(current_user, 'public.workspace_owner_transfer_requests', 'DELETE') as can_delete_owner_transfers,
         has_table_privilege(current_user, 'public.ai_project_credentials', 'SELECT') as can_read_ai_project_credentials,
         has_table_privilege(current_user, 'public.ai_project_credentials', 'INSERT,UPDATE') as can_write_ai_project_credentials,
         has_table_privilege(current_user, 'public.ai_project_credentials', 'DELETE') as can_delete_ai_project_credentials,
         has_table_privilege(current_user, 'public.gpt_access_credentials', 'SELECT') as can_read_publisher_credentials,
         has_table_privilege(current_user, 'public.gpt_access_credentials', 'UPDATE') as can_update_publisher_credentials,
         has_table_privilege(current_user, 'public.gpt_access_credentials', 'INSERT') as can_insert_publisher_credentials,
         has_table_privilege(current_user, 'public.gpt_access_credentials', 'DELETE') as can_delete_publisher_credentials,
         has_schema_privilege(current_user, 'public', 'CREATE') as can_create_in_public`,
    );

    expect(result.rows[0]).toEqual({
      can_read_settings: true,
      can_write_settings: true,
      can_delete_settings: false,
      can_read_audit: true,
      can_insert_audit: true,
      can_update_audit: false,
      can_read_admin_gpt_keys: true,
      can_write_admin_gpt_keys: true,
      can_delete_admin_gpt_keys: false,
      can_read_projects: true,
      can_write_projects: true,
      can_delete_projects: false,
      can_read_knowledge_versions: true,
      can_insert_knowledge_versions: true,
      can_update_knowledge_versions: false,
      can_read_idempotency: true,
      can_write_idempotency: true,
      can_read_owner_transfers: true,
      can_write_owner_transfers: true,
      can_delete_owner_transfers: false,
      can_read_ai_project_credentials: true,
      can_write_ai_project_credentials: true,
      can_delete_ai_project_credentials: true,
      can_read_publisher_credentials: true,
      can_update_publisher_credentials: true,
      can_insert_publisher_credentials: false,
      can_delete_publisher_credentials: false,
      can_create_in_public: false,
    });
  });

  it('can create and update a project while preserving sync revision semantics', async () => {
    const projectId = randomUUID();
    const syncId = randomUUID();
    const slug = `integration-${projectId}`;
    await expect(
      service.transaction(async (client) => {
        await client.query(
          `INSERT INTO public.projects (id, sync_id, slug, name)
           VALUES ($1, $2, $3, 'Integration project')`,
          [projectId, syncId, slug],
        );
        const inserted = await client.query(
          'SELECT sync_revision FROM public.projects WHERE id = $1',
          [projectId],
        );
        expect(Number(inserted.rows[0]?.sync_revision)).toBe(1);
        await client.query(
          "UPDATE public.projects SET name = 'Updated integration project' WHERE id = $1",
          [projectId],
        );
        const updated = await client.query(
          'SELECT sync_revision, updated_at FROM public.projects WHERE id = $1',
          [projectId],
        );
        expect(Number(updated.rows[0]?.sync_revision)).toBe(2);
        expect(updated.rows[0]?.updated_at).toBeTruthy();
        throw new Error('rollback project integration fixture');
      }),
    ).rejects.toThrow('rollback project integration fixture');

    const persisted = await service.query(
      'SELECT id FROM public.projects WHERE id = $1',
      [projectId],
    );
    expect(persisted.rows).toHaveLength(0);
  });

  it('commits successful transactions', async () => {
    const userId = randomUUID();
    try {
      const result = await service.transaction(async (client) => {
        await client.query(
          `INSERT INTO public.app_users (id, email, role, status)
           VALUES ($1, $2, 'reader', 'active')`,
          [userId, `commit-${userId}@example.test`],
        );
        return userId;
      });

      expect(result).toBe(userId);
      const persisted = await service.query<QueryResultRow & { id: string }>(
        'SELECT id FROM public.app_users WHERE id = $1',
        [userId],
      );
      expect(persisted.rows[0]?.id).toBe(userId);
    } finally {
      await service.query('DELETE FROM public.app_users WHERE id = $1', [
        userId,
      ]);
    }
  });

  it('rolls back writes when transaction work fails', async () => {
    const userId = randomUUID();
    await expect(
      service.transaction(async (client) => {
        await client.query(
          `INSERT INTO public.app_users (id, email, role, status)
           VALUES ($1, $2, 'reader', 'active')`,
          [userId, `rollback-${userId}@example.test`],
        );
        throw new Error('force rollback');
      }),
    ).rejects.toThrow('force rollback');

    const result = await service.query<QueryResultRow & { id: string }>(
      'SELECT id FROM public.app_users WHERE id = $1',
      [userId],
    );
    expect(result.rows).toHaveLength(0);
  });
});
