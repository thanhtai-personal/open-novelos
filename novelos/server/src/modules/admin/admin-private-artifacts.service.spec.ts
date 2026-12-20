import { NotFoundException } from '@nestjs/common';
import { AdminPrivateArtifactsService } from '@server/root/modules/admin/admin-private-artifacts.service';

describe('AdminPrivateArtifactsService', () => {
  it('serves the reviewed skill bundle only by its opaque allowlisted id', async () => {
    const artifact = await new AdminPrivateArtifactsService().get(
      'author-skills',
    );

    expect(artifact).toMatchObject({
      contentType: 'application/zip',
      fileName: 'novelos-author-skills.zip',
    });
    expect(artifact.bytes.subarray(0, 2).toString('ascii')).toBe('PK');
  });

  it('uses an exact allowlist instead of accepting file paths', async () => {
    const service = new AdminPrivateArtifactsService();

    await expect(
      service.get('../internal-documents/NOVEL_OS_CORE_CONCEPTS.md'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('serves the Grok skill ZIP through the admin-only artifact allowlist', async () => {
    const artifact = await new AdminPrivateArtifactsService().get(
      'author-grok-skill',
    );

    expect(artifact).toMatchObject({
      contentType: 'application/zip',
      fileName: 'novelos-author-grok-skill.zip',
    });
    expect(artifact.bytes.subarray(0, 2).toString('ascii')).toBe('PK');
  });
});
