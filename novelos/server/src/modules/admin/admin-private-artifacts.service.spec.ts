import { NotFoundException } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AdminPrivateArtifactsService } from '@server/root/modules/admin/admin-private-artifacts.service';

describe('AdminPrivateArtifactsService', () => {
  let artifactsDir: string;
  let service: AdminPrivateArtifactsService;

  beforeAll(async () => {
    artifactsDir = await mkdtemp(join(tmpdir(), 'novelos-artifacts-'));
    await writeFile(
      join(artifactsDir, 'novelos-author-skills.zip'),
      Buffer.from('PK\x03\x04skills'),
    );
    await writeFile(
      join(artifactsDir, 'novelos-author-grok-skill.zip'),
      Buffer.from('PK\x03\x04grok'),
    );
    service = new AdminPrivateArtifactsService(artifactsDir);
  });

  afterAll(async () => {
    await rm(artifactsDir, { recursive: true, force: true });
  });

  it('serves the reviewed skill bundle only by its opaque allowlisted id', async () => {
    const artifact = await service.get('author-skills');

    expect(artifact).toMatchObject({
      contentType: 'application/zip',
      fileName: 'novelos-author-skills.zip',
    });
    expect(artifact.bytes.subarray(0, 2).toString('ascii')).toBe('PK');
  });

  it('uses an exact allowlist instead of accepting file paths', async () => {
    await expect(
      service.get('../internal-documents/NOVEL_OS_CORE_CONCEPTS.md'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('serves the Grok skill ZIP through the admin-only artifact allowlist', async () => {
    const artifact = await service.get('author-grok-skill');

    expect(artifact).toMatchObject({
      contentType: 'application/zip',
      fileName: 'novelos-author-grok-skill.zip',
    });
    expect(artifact.bytes.subarray(0, 2).toString('ascii')).toBe('PK');
  });
});
