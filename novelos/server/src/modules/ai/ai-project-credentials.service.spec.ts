import { ForbiddenException } from '@nestjs/common';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import { AiCreditLedgerService } from '@server/root/modules/ai/ai-credit-ledger.service';
import { AiCreditPaymentsService } from '@server/root/modules/ai/ai-credit-payments.service';
import { AiExecutionService } from '@server/root/modules/ai/ai-execution.service';
import { AiProjectSettingsService } from '@server/root/modules/ai/ai-project-settings.service';
import { AiProviderGatewayService } from '@server/root/modules/ai/ai-provider-gateway.service';
import { encryptAiCredential } from '@server/root/modules/ai/ai-credentials-crypto.util';

const encryptionKey = Buffer.alloc(32, 7).toString('base64');
const projectId = '9fa76136-9de0-586a-9844-95df4f61a3c2';

function createAuthRepository(
  projectOwner: string,
  credentialRows: Record<string, unknown>[] = [],
) {
  const writes: Array<{ table: string; value: unknown; operation: string }> =
    [];
  const authRepository = {
    getProjectOwner: jest.fn().mockResolvedValue({
      id: projectId,
      owner_user_id: projectOwner,
      slug: 'story',
      name: 'Story',
    }),
    listAiProjectCredentialProviders: jest
      .fn()
      .mockResolvedValue(credentialRows.map((row) => row.provider)),
    upsertAiProjectCredential: jest.fn((value: unknown) => {
      writes.push({
        table: 'ai_project_credentials',
        value,
        operation: 'upsert',
      });
      return Promise.resolve();
    }),
    deleteAiProjectCredential: jest.fn(
      (deletedProjectId: string, provider: string) => {
        writes.push({
          table: 'ai_project_credentials',
          value: { projectId: deletedProjectId, provider },
          operation: 'delete',
        });
        return Promise.resolve();
      },
    ),
    getAiProjectCredential: jest.fn(
      (requestedProjectId: string, provider: string) =>
        Promise.resolve(
          credentialRows.find(
            (row) =>
              row.project_id === requestedProjectId &&
              row.provider === provider,
          ) ?? null,
        ),
    ),
  };
  return { authRepository, writes };
}

function createService(
  projectOwner: string,
  credentialRows: Record<string, unknown>[] = [],
) {
  const auth = {
    requireAuthor: jest
      .fn()
      .mockResolvedValue({ id: 'author-1', role: 'editor' }),
  };
  const db = createAuthRepository(projectOwner, credentialRows);
  const supabase = { createServiceRoleClient: jest.fn() };
  const config = {
    aiCredentialsEncryptionKey: encryptionKey,
    aiMaxOutputTokens: 1000,
    aiMaxConcurrentPerUser: 2,
  };
  const ledger = new AiCreditLedgerService(
    auth as never,
    config as never,
    supabase as never,
  );
  const payments = new AiCreditPaymentsService(
    auth as never,
    config as never,
    supabase as never,
  );
  const projectSettings = new AiProjectSettingsService(
    auth as never,
    config as never,
    supabase as never,
    db.authRepository as never,
  );
  const providerGateway = new AiProviderGatewayService(config as never);
  const execution = new AiExecutionService(
    auth as never,
    config as never,
    ledger,
    projectSettings,
    providerGateway,
  );
  const service = new AiCreditsService(
    ledger,
    payments,
    projectSettings,
    execution,
  );
  return { service, providerGateway, auth, ...db };
}

describe('Cloud AI project credentials', () => {
  it('returns provider configured state without returning encrypted material', async () => {
    const encrypted = encryptAiCredential('secret-key', encryptionKey);
    const { service } = createService('author-1', [
      {
        project_id: projectId,
        provider: 'openai',
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        auth_tag: encrypted.authTag,
        key_version: encrypted.keyVersion,
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ]);

    const result = await service.getProjectCredentialStatus(
      { headers: {} } as never,
      projectId,
    );

    expect(result).toEqual({
      projectId,
      configured: { openai: true, anthropic: false },
    });
    expect(JSON.stringify(result)).not.toContain('secret-key');
    expect(JSON.stringify(result)).not.toContain(encrypted.ciphertext);
  });

  it('encrypts a saved key before writing and returns only configured state', async () => {
    const { service, writes } = createService('author-1');

    const result = await service.upsertProjectCredential(
      { headers: {} } as never,
      projectId,
      'openai',
      { apiKey: '  plaintext-secret  ' },
    );

    expect(result).toMatchObject({
      projectId,
      provider: 'openai',
      configured: true,
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].table).toBe('ai_project_credentials');
    expect(JSON.stringify(writes[0].value)).not.toContain('plaintext-secret');
    expect((writes[0].value as Record<string, unknown>).keyVersion).toBe(1);
  });

  it('rejects a user who does not own the project before touching credential rows', async () => {
    const { service, writes } = createService('someone-else');

    await expect(
      service.deleteProjectCredential(
        { headers: {} } as never,
        projectId,
        'anthropic',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(writes).toHaveLength(0);
  });

  it('deletes only the requested provider credential for an owned project', async () => {
    const { service, writes } = createService('author-1');

    const result = await service.deleteProjectCredential(
      { headers: {} } as never,
      projectId,
      'anthropic',
    );

    expect(result).toEqual({ projectId, provider: 'anthropic', deleted: true });
    expect(writes).toEqual([
      {
        table: 'ai_project_credentials',
        value: { projectId, provider: 'anthropic' },
        operation: 'delete',
      },
    ]);
  });

  it('executes BYOK requests with the project credential when the request omits its key', async () => {
    const encrypted = encryptAiCredential('stored-secret', encryptionKey);
    const { service, providerGateway } = createService('author-1', [
      {
        project_id: projectId,
        provider: 'openai',
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        auth_tag: encrypted.authTag,
        key_version: encrypted.keyVersion,
      },
    ]);
    const providerCall = jest
      .spyOn(providerGateway, 'call')
      .mockResolvedValue({ content: 'Done' } as never);

    const result = await service.execute({ headers: {} } as never, {
      projectId,
      requestId: 'request-789',
      provider: 'openai',
      mode: 'byok',
      model: 'gpt-5.6',
      message: 'Help me brainstorm.',
      platformTermsAccepted: false,
    });

    expect(providerCall).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'stored-secret' }),
    );
    expect(result).not.toHaveProperty('apiKey');
  });
});
