import { BadRequestException } from '@nestjs/common';
import {
  buildGithubFileSet,
  buildGithubPushPreview,
  assertNoUnownedGithubOverwrite,
  parseGithubSyncManifest,
  readGithubManifestRecords,
} from '@server/root/modules/github-sync/github-sync-files.util';

const project = {
  id: 'd0ad992f-0699-4ca5-8576-82b777d32583',
  syncId: 'fcd857e9-5097-4b89-802e-e23bac131e63',
  knowledgeVersion: 8,
};

const records = [
  {
    syncId: '5f27eb67-8962-42ea-91cf-b424f556ed7e',
    recordType: 'DOCUMENT' as const,
    subtype: 'CANON',
    title: 'Luật giới',
    sourceRef: 'canon/world-rules.md',
    status: 'APPROVED',
    contentMd: '# Luật giới\n',
    contentJson: { sourcePath: 'canon/world-rules.md' },
    contentHash: 'a'.repeat(64),
    cloudId: 'document-id',
    revision: 3,
  },
  {
    syncId: '4a032d53-89a4-4368-bd6d-612be2340290',
    recordType: 'SKILL' as const,
    subtype: 'STYLE',
    title: 'novel-style',
    sourceRef: 'skills/novel-style/SKILL.md',
    status: 'ACTIVE',
    contentMd: '---\nname: novel-style\n---\n',
    contentJson: { name: 'novel-style', indexing: { category: 'STYLE' } },
    contentHash: 'b'.repeat(64),
    cloudId: 'skill-id',
    revision: 2,
  },
];

describe('GitHub file-compatible project snapshot', () => {
  it('writes source files, Local metadata, skill index and a sync manifest under the selected root', () => {
    const result = buildGithubFileSet({ project, records }, 'stories/demo');

    expect(result.files.get('stories/demo/canon/world-rules.md')).toBe(
      '# Luật giới\n',
    );
    expect(
      result.files.get('stories/demo/canon/world-rules.md.metadata'),
    ).toContain(records[0].syncId);
    expect(
      result.files.get('stories/demo/skills/novel-style/skill.index.json'),
    ).toContain('novel-style');
    expect(
      result.files.get('stories/demo/.novelos/github-sync-manifest.json'),
    ).toContain(records[0].contentHash);
    expect(result.manifest).not.toHaveProperty('projectId');
    expect(result.manifest.records[0]).not.toHaveProperty('cloudId');
    expect(result.manifest.records[0]).not.toHaveProperty('revision');
  });

  it('rejects traversal and absolute source paths', () => {
    expect(() =>
      buildGithubFileSet(
        {
          project,
          records: [{ ...records[0], sourceRef: '../secret.md' }],
        },
        '',
      ),
    ).toThrow('GITHUB_SYNC_PATH_INVALID');
    expect(() => buildGithubFileSet({ project, records }, '/absolute')).toThrow(
      'GITHUB_SYNC_ROOT_INVALID',
    );
  });

  it('rejects safe-looking paths outside the Local workspace allowlist', () => {
    expect(() =>
      buildGithubFileSet(
        {
          project,
          records: [
            {
              ...records[0],
              sourceRef: '.github/workflows/publish.yml',
            },
          ],
        },
        '',
      ),
    ).toThrow('GITHUB_SYNC_PATH_NOT_ALLOWED');
    expect(() =>
      buildGithubFileSet(
        {
          project,
          records: [
            {
              ...records[1],
              sourceRef: 'skills/novel-style/other.md',
            },
          ],
        },
        '',
      ),
    ).toThrow('GITHUB_SYNC_PATH_NOT_ALLOWED');
  });

  it('exports character reference documents from the characters workspace tree', () => {
    const characterReference = {
      ...records[0],
      subtype: 'CHARACTER_REFERENCE',
      sourceRef: 'characters/dao-mon/README.md',
    };

    const result = buildGithubFileSet(
      { project, records: [characterReference] },
      '',
    );

    expect(result.files.get(characterReference.sourceRef)).toBe(
      characterReference.contentMd,
    );
  });

  it('deletes only paths owned by the previous NovelOS manifest', () => {
    const desired = buildGithubFileSet({ project, records }, 'story');
    const removed = {
      ...records[0],
      syncId: 'e7c71278-af15-46f5-be62-a5756e84bd0d',
      sourceRef: 'canon/removed.md',
      title: 'Removed',
      contentMd: '# removed\n',
      contentHash: 'c'.repeat(64),
    };
    const previous = buildGithubFileSet(
      { project, records: [...records, removed] },
      'story',
    );
    const previousManifest = parseGithubSyncManifest(
      previous.files.get('story/.novelos/github-sync-manifest.json') ?? '',
    );
    const remote = new Map(desired.files);
    remote.set('story/canon/world-rules.md', '# changed\n');
    remote.set('story/canon/removed.md', '# removed\n');
    remote.set('story/README.md', 'keep me');

    const preview = buildGithubPushPreview(
      desired.files,
      remote,
      previousManifest,
    );

    expect(preview.actions).toContainEqual({
      action: 'UPDATE',
      path: 'story/canon/world-rules.md',
    });
    expect(preview.actions).toContainEqual({
      action: 'DELETE',
      path: 'story/canon/removed.md',
    });
    expect(
      preview.actions.some((item) => item.path === 'story/README.md'),
    ).toBe(false);
  });

  it('refuses to overwrite an existing path not owned by a NovelOS manifest', () => {
    const desired = buildGithubFileSet({ project, records }, 'story');
    const remote = new Map([
      ['story/canon/world-rules.md', '# unrelated repository content\n'],
    ]);

    expect(() =>
      assertNoUnownedGithubOverwrite(desired.files, remote, null),
    ).toThrow('GITHUB_SYNC_UNOWNED_PATH_CONFLICT');
    expect(() =>
      assertNoUnownedGithubOverwrite(desired.files, remote, desired.manifest),
    ).not.toThrow();
  });

  it('rejects a manifest that claims an unrelated repository file', () => {
    const desired = buildGithubFileSet({ project, records }, 'story');
    const manifestPath = 'story/.novelos/github-sync-manifest.json';
    const manifest = parseGithubSyncManifest(
      desired.files.get(manifestPath) ?? '',
    );
    const unsafe = {
      ...manifest,
      files: [...manifest.files, { path: 'README.md', sha256: 'c'.repeat(64) }],
    };

    expect(() => parseGithubSyncManifest(JSON.stringify(unsafe))).toThrow(
      'GITHUB_SYNC_MANIFEST_INVALID',
    );
  });

  it('rejects duplicate record identities and source paths', () => {
    const desired = buildGithubFileSet({ project, records }, 'story');
    const manifest = desired.manifest;
    const duplicateIdentity = {
      ...manifest,
      records: [
        manifest.records[0],
        { ...manifest.records[1], syncId: manifest.records[0].syncId },
      ],
    };
    const duplicatePath = {
      ...manifest,
      records: [
        ...manifest.records,
        {
          ...manifest.records[0],
          syncId: 'e7c71278-af15-46f5-be62-a5756e84bd0d',
        },
      ],
    };

    expect(() =>
      parseGithubSyncManifest(JSON.stringify(duplicateIdentity)),
    ).toThrow('GITHUB_SYNC_MANIFEST_INVALID');
    expect(() =>
      parseGithubSyncManifest(JSON.stringify(duplicatePath)),
    ).toThrow('GITHUB_SYNC_MANIFEST_INVALID');
    let duplicatePathError: unknown;
    try {
      buildGithubFileSet(
        {
          project,
          records: [
            ...records,
            {
              ...records[0],
              syncId: 'e7c71278-af15-46f5-be62-a5756e84bd0d',
            },
          ],
        },
        'story',
      );
    } catch (error) {
      duplicatePathError = error;
    }
    expect(duplicatePathError).toBeInstanceOf(BadRequestException);
    const response = (
      duplicatePathError as BadRequestException
    ).getResponse() as {
      code: string;
      message: string;
      conflicts: Array<{
        reason: string;
        value: string;
        records: Array<{ syncId: string; recordType: string; title: string }>;
      }>;
    };
    expect(response.code).toBe('GITHUB_SYNC_RECORD_DUPLICATE');
    expect(response.message).toContain('canon/world-rules.md');
    expect(response.conflicts).toEqual([
      {
        reason: 'SOURCE_REF',
        value: 'canon/world-rules.md',
        records: [
          {
            syncId: records[0].syncId,
            recordType: 'DOCUMENT',
            title: records[0].title,
          },
          {
            syncId: 'e7c71278-af15-46f5-be62-a5756e84bd0d',
            recordType: 'DOCUMENT',
            title: records[0].title,
          },
        ],
      },
    ]);
  });

  it('reconstructs bounded Cloud records from a valid repository manifest', () => {
    const fileSet = buildGithubFileSet({ project, records }, 'story');
    const restored = readGithubManifestRecords(fileSet.files, 'story');

    expect(restored).toHaveLength(2);
    expect(restored[0]).toMatchObject({
      syncId: records[0].syncId,
      contentMd: records[0].contentMd,
      sourceRef: records[0].sourceRef,
    });
  });

  it('rejects content that does not match the repository manifest hash', () => {
    const fileSet = buildGithubFileSet({ project, records }, 'story');
    fileSet.files.set('story/canon/world-rules.md', '# tampered\n');

    expect(() => readGithubManifestRecords(fileSet.files, 'story')).toThrow(
      'GITHUB_SYNC_MANIFEST_HASH_MISMATCH',
    );
  });

  it('preserves source bytes instead of creating a push-pull newline diff', () => {
    const withoutTrailingNewline = [
      { ...records[0], contentMd: '# exact bytes' },
    ];
    const fileSet = buildGithubFileSet(
      { project, records: withoutTrailingNewline },
      '',
    );

    expect(fileSet.files.get('canon/world-rules.md')).toBe('# exact bytes');
    expect(readGithubManifestRecords(fileSet.files, '')[0]?.contentMd).toBe(
      '# exact bytes',
    );
  });

  it('rejects an outbound file that exceeds the direct sync safety limit', () => {
    expect(() =>
      buildGithubFileSet(
        {
          project,
          records: [{ ...records[0], contentMd: 'x'.repeat(5_000_001) }],
        },
        '',
      ),
    ).toThrow('GITHUB_SYNC_CONTENT_TOO_LARGE');
  });
});
