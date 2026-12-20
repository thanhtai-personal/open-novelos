import {
  projectTimelinePoint,
  selectTimelineOwner,
  timelineCheckpointByChapter,
  timelineFirstInvalidChapter,
  type TimelineOwner,
  type TimelineVersion,
} from '@server/root/modules/workspace-sync/cloud-chapter-timeline-window.util';

const manuscript = (chapter: number, status = 'approved'): TimelineOwner => ({
  id: `doc-${chapter}`,
  sync_id: `sync-${chapter}`,
  document_type: 'CHAPTER',
  slug: `chapter-${chapter}`,
  title: `Chapter ${chapter}`,
  metadata_json: {
    chapterNumber: chapter,
    sourceLifecycle: status.toUpperCase(),
  },
  current_active_version_id: `version-${chapter}`,
  current_raw_version_id: null,
  current_approved_version_id: `version-${chapter}`,
});

const publicManuscript = (chapter: number): TimelineOwner => ({
  ...manuscript(chapter, 'published'),
  current_author_view_version_id: `version-${chapter}`,
  current_public_version_id: `version-${chapter}`,
  current_approved_version_id: null,
});

const versions = (...chapters: number[]) =>
  new Map<string, TimelineVersion>(
    chapters.map((chapter) => [
      `version-${chapter}`,
      {
        id: `version-${chapter}`,
        status: 'PUBLISHED',
        version_kind: 'PUBLIC',
        version_number: 1,
      },
    ]),
  );

describe('Cloud chapter timeline window', () => {
  it('selects RAW when no EDIT or ACTIVE PUBLIC exists', () => {
    const owner = { ...manuscript(8), current_raw_version_id: 'raw-8' };
    const selected = selectTimelineOwner(
      [owner],
      new Map([
        ...versions(8),
        [
          'raw-8',
          {
            id: 'raw-8',
            status: 'RAW',
            version_kind: 'RAW',
            version_number: 20,
          },
        ],
      ]),
    );
    expect(selected?.version.id).toBe('raw-8');
    expect(selected?.status).toBe('raw');
  });

  it('propagates a changed earlier checkpoint to a later paginated chapter', () => {
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 1,
          chapterId: 'doc-1',
          chapterVersionId: 'old-version',
          sourceStatus: 'published',
          projectionStatus: 'stale',
          invalidatedByAuthorRefresh: true,
        },
        {
          chapter: 2,
          chapterId: 'doc-2',
          chapterVersionId: 'version-2',
          sourceStatus: 'published',
          projectionStatus: 'current',
          projections: [{ id: 'p2', characterId: 'char-b' }],
        },
      ],
    });
    const allVersions = versions(1, 2);
    const firstInvalidChapter = timelineFirstInvalidChapter(
      checkpoint,
      [publicManuscript(1), publicManuscript(2)],
      allVersions,
    );
    expect(firstInvalidChapter).toBe(1);
    const point = projectTimelinePoint({
      chapter: 2,
      owners: [publicManuscript(2)],
      versions: allVersions,
      latestChapter: 2,
      checkpoint,
      corrections: null,
      firstInvalidChapter,
      includeProjections: false,
    });
    expect(point?.projectionStatus).toBe('stale');
    expect(point?.projections).toHaveLength(0);
    expect(point?.isCurrent).toBe(true);
  });

  it('includes only the selected chapter projection when requested', () => {
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 3,
          chapterId: 'doc-3',
          chapterVersionId: 'version-3',
          sourceStatus: 'published',
          projectionStatus: 'current',
          projections: [
            {
              id: 'b-3',
              characterId: 'char-b',
              stateAfterChapter: { location: 'forest' },
            },
          ],
        },
      ],
    });
    const shared = {
      chapter: 3,
      owners: [publicManuscript(3)],
      versions: versions(3),
      latestChapter: 3,
      checkpoint,
      corrections: null,
      firstInvalidChapter: Infinity,
    };
    const navigation = projectTimelinePoint({
      ...shared,
      includeProjections: false,
    });
    const detail = projectTimelinePoint({
      ...shared,
      includeProjections: true,
      profiles: [{ id: 'char-b', sourceRef: 'characters/b.md' }],
    });
    expect(navigation?.projections).toEqual([]);
    expect(detail?.projections).toHaveLength(1);
    expect(detail?.projections[0].id).toBe('b-3');
    expect(detail?.manuscriptSyncId).toBe('sync-3');
  });

  it('never promotes planned chapters to active or invents projections', () => {
    const owner: TimelineOwner = {
      ...manuscript(4),
      document_type: 'CHAPTER_OUTLINE',
    };
    const point = projectTimelinePoint({
      chapter: 4,
      owners: [owner],
      versions: versions(4),
      latestChapter: 3,
      checkpoint: timelineCheckpointByChapter({
        chapters: [
          {
            chapter: 4,
            chapterVersionId: 'deleted-chapter-version',
            unresolvedCharacters: ['Historical Character'],
            projections: [
              { id: 'old-projection', characterId: 'old-character' },
            ],
          },
        ],
      }),
      corrections: null,
      firstInvalidChapter: Infinity,
      includeProjections: true,
    });
    expect(point?.sourceStatus).toBe('planned');
    expect(point?.isCurrent).toBe(false);
    expect(point?.projections).toEqual([]);
    expect(point?.unresolvedCharacters).toEqual([]);
  });

  it('does not expose legacy event data after a version switch', () => {
    const owner = publicManuscript(5);
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 5,
          chapterId: owner.id,
          chapterVersionId: 'old-version',
          projectionStatus: 'stale',
          invalidatedByAuthorRefresh: true,
          unresolvedCharacters: ['Ghost Character'],
        },
      ],
    });
    const point = projectTimelinePoint({
      chapter: 5,
      owners: [owner],
      versions: versions(5),
      latestChapter: 5,
      checkpoint,
      corrections: null,
      firstInvalidChapter: timelineFirstInvalidChapter(
        checkpoint,
        [owner],
        versions(5),
      ),
      includeProjections: true,
    });
    expect(point?.projectionStatus).toBe('stale');
    expect(point?.unresolvedCharacters).toEqual([]);
  });

  it('marks a checkpoint with stale projections as an invalid boundary even if the detail is not fetched', () => {
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 2,
          chapterId: 'doc-2',
          chapterVersionId: 'version-2',
          sourceStatus: 'published',
          projectionStatus: 'current',
          hasStaleProjections: true,
        },
      ],
    });
    expect(
      timelineFirstInvalidChapter(
        checkpoint,
        [publicManuscript(2)],
        versions(2),
      ),
    ).toBe(2);
  });
});

describe('Cloud provisional version selection', () => {
  it('keeps a partial provisional projection visible without an event ledger', () => {
    const owner = {
      ...manuscript(2),
      current_raw_version_id: 'raw-2',
      current_author_view_version_id: 'raw-2',
    };
    const selected = new Map([
      ...versions(2),
      [
        'raw-2',
        { id: 'raw-2', status: 'RAW', version_kind: 'RAW', version_number: 2 },
      ],
    ]);
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 2,
          chapterId: 'doc-2',
          chapterVersionId: 'raw-2',
          projectionStatus: 'partial',
          unresolvedCharacters: ['Unknown'],
          projections: [{ id: 'projection-2', characterId: 'char-2' }],
        },
      ],
    });
    const point = projectTimelinePoint({
      chapter: 2,
      owners: [owner],
      versions: selected,
      latestChapter: 2,
      checkpoint,
      corrections: null,
      firstInvalidChapter: Infinity,
      includeProjections: true,
    });
    expect(point?.projectionStatus).toBe('partial');
    expect(point?.projections[0].stale).toBe(false);
    expect(point?.unresolvedCharacters).toEqual(['Unknown']);
    expect(point).not.toHaveProperty('timelineEvents');
  });

  it('prefers the author-selected EDIT version over ACTIVE PUBLIC', () => {
    const owner = {
      ...publicManuscript(2),
      current_edit_version_id: 'edit-2',
      current_author_view_version_id: 'edit-2',
    };
    const selected = selectTimelineOwner(
      [owner],
      new Map([
        ...versions(2),
        [
          'edit-2',
          {
            id: 'edit-2',
            status: 'DRAFT',
            version_kind: 'EDIT',
            version_number: 9,
          },
        ],
      ]),
    );
    expect(selected?.version.id).toBe('edit-2');
    expect(selected?.status).toBe('edit');
  });

  it('flags a provisional projection with an old source version as stale', () => {
    const owner = {
      ...manuscript(3),
      current_raw_version_id: 'raw-3',
      current_author_view_version_id: 'raw-3',
    };
    const selected = new Map([
      ...versions(3),
      [
        'raw-3',
        { id: 'raw-3', status: 'RAW', version_kind: 'RAW', version_number: 10 },
      ],
    ]);
    const checkpoint = timelineCheckpointByChapter({
      chapters: [
        {
          chapter: 3,
          chapterId: 'doc-3',
          chapterVersionId: 'old-raw',
          projectionStatus: 'stale',
          invalidatedByAuthorRefresh: true,
          projections: [{ id: 'projection-3', characterId: 'char-3' }],
        },
      ],
    });
    const point = projectTimelinePoint({
      chapter: 3,
      owners: [owner],
      versions: selected,
      latestChapter: 3,
      checkpoint,
      corrections: null,
      firstInvalidChapter: timelineFirstInvalidChapter(
        checkpoint,
        [owner],
        selected,
      ),
      includeProjections: true,
    });
    expect(point?.projectionStatus).toBe('stale');
    expect(point?.projections[0].stale).toBe(true);
  });
});

describe('CP-07 shared CURRENT version policy parity', () => {
  it('uses pinned ACTIVE PUBLIC even when EDIT or RAW is newer', () => {
    const owner = {
      ...manuscript(11),
      current_author_view_version_id: 'published-11',
      current_public_version_id: 'published-11',
      current_edit_version_id: 'edit-11',
      current_raw_version_id: 'raw-11',
    };
    const selected = selectTimelineOwner(
      [owner],
      new Map<string, TimelineVersion>([
        ...versions(11),
        [
          'published-11',
          {
            id: 'published-11',
            document_id: owner.id,
            version_kind: 'PUBLIC',
            status: 'PUBLISHED',
            version_number: 3,
          },
        ],
        [
          'edit-11',
          {
            id: 'edit-11',
            document_id: owner.id,
            version_kind: 'EDIT',
            status: 'DRAFT',
            version_number: 8,
          },
        ],
        [
          'raw-11',
          {
            id: 'raw-11',
            document_id: owner.id,
            version_kind: 'RAW',
            status: 'RAW',
            version_number: 9,
          },
        ],
      ]),
    );
    expect(selected?.version.id).toBe('published-11');
  });

  it('prefers the author-selected DRAFT EDIT over legacy approved when no PUBLIC is active', () => {
    const owner = {
      ...manuscript(12),
      current_edit_version_id: 'edit-12',
      current_author_view_version_id: 'edit-12',
    };
    const selected = selectTimelineOwner(
      [owner],
      new Map<string, TimelineVersion>([
        [
          'version-12',
          {
            id: 'version-12',
            document_id: owner.id,
            version_kind: 'APPROVED',
            status: 'APPROVED',
            version_number: 1,
          },
        ],
        [
          'edit-12',
          {
            id: 'edit-12',
            document_id: owner.id,
            version_kind: 'EDIT',
            status: 'DRAFT',
            version_number: 5,
          },
        ],
      ]),
    );
    expect(selected?.version.id).toBe('edit-12');
    expect(selected?.status).toBe('edit');
  });

  it('selects RAW when there are no PUBLIC, EDIT or approved candidates', () => {
    const owner = {
      ...manuscript(13),
      current_active_version_id: null,
      current_approved_version_id: null,
      current_raw_version_id: 'raw-13',
    };
    const selected = selectTimelineOwner(
      [owner],
      new Map<string, TimelineVersion>([
        [
          'raw-13',
          {
            id: 'raw-13',
            document_id: owner.id,
            version_kind: 'RAW',
            status: 'RAW',
            version_number: 7,
          },
        ],
      ]),
    );
    expect(selected?.version.id).toBe('raw-13');
    expect(selected?.status).toBe('raw');
  });
});
