import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('chapter publication branch policy', () => {
  const service = readFileSync(
    resolve(process.cwd(), 'src/modules/stories/story-publication.service.ts'),
    'utf8',
  );
  const cloudSnapshot = readFileSync(
    resolve(
      process.cwd(),
      '../web/src/modules/publishing/domain/public-story-snapshot.ts',
    ),
    'utf8',
  );
  const versionHistory = readFileSync(
    resolve(
      process.cwd(),
      'src/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access.ts',
    ),
    'utf8',
  );

  it('publishes Cloud chapters by approved version identity rather than client prose', () => {
    expect(service).toMatch(/publish_author_chapter_snapshots/u);
    expect(service).toMatch(/approvedVersionId:\s*chapter\.approvedVersionId/u);
    expect(cloudSnapshot).toMatch(/approvedVersionId:\s*record\.versionId/u);
    expect(cloudSnapshot).toMatch(/documentId:\s*record\.cloudId/u);
    expect(cloudSnapshot).toMatch(/record\.versionKind\s*===\s*"APPROVED"/u);
  });

  it('routes explicit local-author prose through the transactional snapshot RPC', () => {
    expect(service).not.toMatch(/client\.rpc\('publish_story_chapters'/u);
    expect(service).toMatch(/content: chapter\.content/u);
  });

  it('keeps chapter branches visible in version history', () => {
    expect(versionHistory).toMatch(
      /\[\s*'RAW',\s*'EDIT',\s*'APPROVED',\s*'PUBLIC',\s*'RELEASE'\s*\]/u,
    );
    expect(versionHistory).toMatch(/current_raw_version_id/u);
    expect(versionHistory).toMatch(/current_edit_version_id/u);
    expect(versionHistory).toMatch(/current_approved_version_id/u);
    expect(versionHistory).toMatch(/current_public_version_id/u);
  });
});
