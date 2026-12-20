import { buildAuthorOutlineGraphProjection } from '@server/root/modules/author-mcp/author-mcp-outline-graph-projection';

describe('Author MCP outline graph projection', () => {
  it('uses the same lifecycle groups for current outline nodes instead of treating the active owner as the whole tree', () => {
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: {
          id: 'snapshot-1',
          source_knowledge_version: 'kv_12',
        },
        nodes: [
          {
            node_id: 'node-current-l2',
            kind: 'outline',
            subtype: 'MAJOR_ARC',
            label: 'Đời thường bị lệnh tập kết cắt ngang',
            status: 'APPROVED',
            provenance_json: {
              outlineUnitStableId: 'l2-2',
              documentId: 'outline-l2',
              versionId: 'version-l2',
            },
            data_json: { stableId: 'l2-2', resolutionLevel: 2, order: 2 },
          },
          {
            node_id: 'node-current-l3',
            kind: 'outline',
            subtype: 'EVENT_SEQUENCE',
            label: 'Dấu hiệu trước lệnh',
            status: 'APPROVED',
            provenance_json: { outlineUnitStableId: 'l3-3' },
            data_json: { stableId: 'l3-3', resolutionLevel: 3, order: 3 },
          },
          {
            node_id: 'node-pending',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Proposal',
            status: 'PENDING_REVIEW',
            provenance_json: {},
            data_json: { stableId: 'pending-1' },
          },
          {
            node_id: 'node-rejected',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Rejected',
            status: 'REJECTED',
            provenance_json: {},
            data_json: { stableId: 'rejected-1' },
          },
          {
            node_id: 'node-stale',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Stale',
            status: 'STALE',
            provenance_json: {},
            data_json: { stableId: 'stale-1' },
          },
        ],
      },
      [
        {
          cloudId: 'outline-l2',
          syncId: 'live-l2',
          subtype: 'CHAPTER_OUTLINE',
          status: 'APPROVED',
          deleted: false,
        },
      ],
    );

    expect(result).toMatchObject({
      source: 'ACTIVE_STORY_GRAPH',
      snapshotId: 'snapshot-1',
      knowledgeVersion: 'kv_12',
      counts: {
        current: 2,
        pending: 1,
        superseded: 0,
        rejected: 0,
      },
    });
    expect(result.units.map((unit) => unit.stableId)).toEqual([
      'l2-2',
      'l3-3',
      'pending-1',
    ]);
    expect(result.units[0]).toMatchObject({
      title: 'Đời thường bị lệnh tập kết cắt ngang',
      type: 'MAJOR_ARC',
      status: 'APPROVED',
      documentId: 'outline-l2',
      versionId: 'version-l2',
    });
    expect(result.units).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stableId: 'rejected-1' }),
        expect.objectContaining({ stableId: 'stale-1' }),
      ]),
    );
  });

  it('overlays live Cloud ARC_OUTLINE records like the dashboard unified projection', () => {
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: {
          id: 'snapshot-1',
          source_knowledge_version: 'kv_11',
        },
        nodes: [
          {
            node_id: 'cloud-outline-unit:outline-sync:old',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Old snapshot copy',
            status: 'APPROVED',
            provenance_json: {
              source: 'cloud-current-record',
              outlineUnitStableId: 'old',
            },
            data_json: { stableId: 'old', resolutionLevel: 2, order: 1 },
          },
          {
            node_id: 'manual-outline',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Manual graph node',
            status: 'CURRENT',
            provenance_json: { source: 'manual' },
            data_json: { stableId: 'manual', resolutionLevel: 1, order: 1 },
          },
        ],
      },
      [
        {
          syncId: 'outline-sync',
          cloudId: 'outline-doc',
          subtype: 'ARC_OUTLINE',
          title: 'Current Cloud outline',
          sourceRef: 'canon/05-dan-y/current.md',
          status: 'APPROVED',
          versionId: 'outline-v2',
          deleted: false,
          contentJson: {
            resolutionLevel: 2,
            outlineUnits: [
              {
                stableId: 'live-1',
                type: 'major-arc',
                title: 'Live Cloud node 1',
                order: 1,
              },
              {
                stableId: 'live-2',
                type: 'event-sequence',
                title: 'Live Cloud node 2',
                order: 2,
              },
            ],
          },
        },
        {
          syncId: 'rejected-sync',
          subtype: 'ARC_OUTLINE',
          status: 'REJECTED',
          deleted: false,
          contentJson: {
            outlineUnits: [
              {
                stableId: 'rejected-live',
                type: 'arc',
                title: 'Must not be current',
                order: 1,
              },
            ],
          },
        },
      ],
    );

    expect(result.counts.current).toBe(3);
    expect(result.units.map((unit) => unit.stableId)).toEqual([
      'manual',
      'live-1',
      'live-2',
    ]);
    expect(result.units).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ stableId: 'old' })]),
    );
    expect(result.units[1]).toMatchObject({
      documentId: 'outline-doc',
      versionId: 'outline-v2',
      ownerDocumentSyncId: 'outline-sync',
    });
  });

  it('projects outline review lifecycle and counts reviews once like the dashboard', () => {
    const result = buildAuthorOutlineGraphProjection(
      null,
      [],
      [
        {
          id: 'review-rejected',
          targetId: 'outline-doc',
          status: 'REJECTED',
          title: 'Rejected refinement',
          proposalOutline: {
            versionId: 'proposal-v1',
            versionStatus: 'REJECTED',
            resolutionLevel: 3,
            outlineUnits: [
              {
                stableId: 'r-1',
                type: 'event',
                title: 'Rejected unit 1',
                order: 1,
              },
              {
                stableId: 'r-2',
                type: 'event',
                title: 'Rejected unit 2',
                order: 2,
              },
            ],
          },
        },
        {
          id: 'review-pending',
          targetId: 'outline-doc',
          status: 'PENDING_REVIEW',
          title: 'Pending refinement',
          proposalOutline: {
            versionId: 'proposal-v2',
            versionStatus: 'PENDING_REVIEW',
            resolutionLevel: 4,
            outlineUnits: [
              {
                stableId: 'p-1',
                type: 'beat',
                title: 'Pending unit',
                order: 1,
              },
            ],
          },
        },
        {
          id: 'review-stale',
          targetId: 'outline-doc',
          status: 'STALE',
          title: 'Stale refinement',
          proposalOutline: {
            versionId: 'proposal-v3',
            versionStatus: 'STALE',
            resolutionLevel: 4,
            outlineUnits: [
              {
                stableId: 'stale-1',
                type: 'beat',
                title: 'Stale unit',
                order: 1,
              },
            ],
          },
        },
      ],
    );

    expect(result.counts).toEqual({
      current: 0,
      pending: 1,
      superseded: 0,
      rejected: 1,
    });
    expect(result.units).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          selectionId: 'cloud-outline-proposal:review-pending:p-1',
          stableId: 'p-1',
          statusGroup: 'pending',
          reviewId: 'review-pending',
        }),
        expect.objectContaining({
          selectionId: 'cloud-outline-proposal:review-rejected:r-1',
          stableId: 'r-1',
          statusGroup: 'rejected',
          reviewId: 'review-rejected',
        }),
        expect.objectContaining({
          selectionId: 'cloud-outline-proposal:review-rejected:r-2',
          stableId: 'r-2',
          statusGroup: 'rejected',
          reviewId: 'review-rejected',
        }),
      ]),
    );
    expect(result.units).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stableId: 'stale-1' }),
      ]),
    );
  });

  it('keeps an unstructured current Cloud outline visible as a repairable placeholder', () => {
    const result = buildAuthorOutlineGraphProjection(null, [
      {
        syncId: 'legacy-outline',
        cloudId: 'legacy-doc',
        subtype: 'ARC_OUTLINE',
        title: 'Legacy outline',
        sourceRef: 'canon/05-dan-y/legacy.md',
        status: 'APPROVED',
        deleted: false,
        contentJson: { resolutionLevel: 2, outlineUnits: [] },
      },
    ]);

    expect(result.counts.current).toBe(1);
    expect(result.units).toEqual([
      expect.objectContaining({
        graphNodeId: 'cloud-arc-outline:legacy-outline',
        stableId: 'unstructured:legacy-outline',
        title: 'Legacy outline',
        type: 'ARC_OUTLINE_UNSTRUCTURED',
        status: 'NEEDS_STRUCTURE',
        requiresStructure: true,
      }),
    ]);
  });

  it('hides deleted-owner snapshot and approved review nodes while keeping manual outlines', () => {
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: { id: 'snapshot-1', source_knowledge_version: 'kv_99' },
        nodes: [
          {
            node_id: 'cloud-outline-unit:deleted-sync:old',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Deleted outline',
            status: 'APPROVED_TO_SOURCE',
            provenance_json: {
              documentId: 'deleted-outline',
              syncId: 'deleted-sync',
            },
            data_json: { stableId: 'old', resolutionLevel: 2 },
          },
          {
            node_id: 'manual-outline',
            kind: 'outline',
            subtype: 'ARC',
            label: 'Manual outline',
            status: 'CURRENT',
            provenance_json: {},
            data_json: { stableId: 'manual', resolutionLevel: 1 },
          },
        ],
      },
      [],
      [
        {
          id: 'approved-review',
          targetId: 'deleted-outline',
          status: 'APPROVED',
          proposalOutline: {
            resolutionLevel: 2,
            versionStatus: 'APPROVED',
            outlineUnits: [
              { stableId: 'old', type: 'arc', title: 'Old outline', order: 1 },
            ],
          },
        },
      ],
    );

    expect(result.units.map((unit) => unit.stableId)).toEqual(['manual']);
    expect(result.counts.current).toBe(1);
  });

  it('returns an empty projection when no active Story Graph is available', () => {
    expect(buildAuthorOutlineGraphProjection(null)).toEqual({
      source: 'NONE',
      snapshotId: null,
      knowledgeVersion: null,
      counts: {
        current: 0,
        pending: 0,
        superseded: 0,
        rejected: 0,
      },
      units: [],
    });
  });
  it('shows ten approved L1 milestones only once when both Cloud and active graph contain them', () => {
    const stableIds = Array.from(
      { length: 10 },
      (_, index) => `l1-clean-${index + 1}`,
    );
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: { id: 'active-graph', source_knowledge_version: 'kv_1204' },
        nodes: stableIds.map((stableId, index) => ({
          node_id: `outline:current-document:${stableId}`,
          kind: 'outline',
          subtype: 'spine',
          label: `L1 milestone ${index + 1}`,
          status: 'APPROVED',
          provenance_json: {
            source: 'cloud-outline-current',
            documentId: 'current-document',
            stableId,
            versionId: 'approved-version',
          },
          data_json: { stableId, resolutionLevel: 1, order: index + 1 },
        })),
      },
      [
        {
          syncId: 'current-outline-sync',
          cloudId: 'current-document',
          subtype: 'ARC_OUTLINE',
          title: 'Approved ten milestones',
          status: 'APPROVED',
          deleted: false,
          versionId: 'approved-version',
          sourceRef: 'outlines/current.md',
          contentJson: {
            resolutionLevel: 1,
            outlineUnits: stableIds.map((stableId, index) => ({
              stableId,
              title: `L1 milestone ${index + 1}`,
              type: 'spine',
              order: index + 1,
            })),
          },
        },
      ],
    );
    expect(result.counts.current).toBe(10);
    expect(result.units).toHaveLength(10);
    expect(new Set(result.units.map((unit) => unit.stableId)).size).toBe(10);
    expect(
      result.units.every((unit) =>
        unit.graphNodeId?.startsWith('cloud-outline-unit:'),
      ),
    ).toBe(true);
  });

  it('does not merge unrelated manual nodes that have coincidentally matching stable IDs', () => {
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: { id: 'active-graph' },
        nodes: [
          {
            node_id: 'manual-node',
            kind: 'outline',
            label: 'Independent manual node',
            status: 'CURRENT',
            provenance_json: { source: 'manual' },
            data_json: { stableId: 'shared-stable', resolutionLevel: 1 },
          },
        ],
      },
      [
        {
          syncId: 'current-sync',
          cloudId: 'current-document',
          subtype: 'ARC_OUTLINE',
          status: 'APPROVED',
          deleted: false,
          contentJson: {
            resolutionLevel: 1,
            outlineUnits: [
              {
                stableId: 'shared-stable',
                type: 'spine',
                title: 'Cloud node',
                order: 1,
              },
            ],
          },
        },
      ],
    );
    expect(result.counts.current).toBe(2);
  });

  it('deduplicates approved L2 review history for the same semantic owner while keeping distinct owners', () => {
    const cloudRecords = [
      {
        syncId: 'l1-sync',
        cloudId: 'l1-doc',
        subtype: 'ARC_OUTLINE',
        status: 'APPROVED',
        deleted: false,
        contentJson: {
          resolutionLevel: 1,
          outlineUnits: [
            {
              stableId: 'l1-doi-hu-quy-long',
              type: 'arc',
              title: 'Đời hư quỷ long',
              order: 1,
            },
          ],
        },
      },
      {
        syncId: 'l2-sync',
        cloudId: 'l2-doc',
        subtype: 'ARC_OUTLINE',
        status: 'APPROVED',
        deleted: false,
        contentJson: {
          resolutionLevel: 3,
          outlineUnits: [
            {
              stableId: 'current-l3',
              type: 'arc',
              title: 'Current L3',
              order: 1,
            },
          ],
        },
      },
      {
        syncId: 'other-sync',
        cloudId: 'other-doc',
        subtype: 'ARC_OUTLINE',
        status: 'APPROVED',
        deleted: false,
        contentJson: {
          resolutionLevel: 3,
          outlineUnits: [
            { stableId: 'other-l3', type: 'arc', title: 'Other L3', order: 1 },
          ],
        },
      },
    ];
    const review = (id: string, owner: string, date: string) => ({
      id,
      status: 'APPROVED',
      targetId: owner,
      reviewedAt: date,
      proposalOutline: {
        versionId: id + '-version',
        versionStatus: 'APPROVED',
        resolutionLevel: 2,
        outlineUnits: [
          {
            stableId: 'l2-shared',
            type: 'arc',
            order: 1,
            title: id,
          },
        ],
      },
    });
    const result = buildAuthorOutlineGraphProjection(
      { snapshot: { id: 'active' }, nodes: [] },
      cloudRecords,
      [
        review('older', 'l2-doc', '2026-10-01T00:00:00Z'),
        review('another-owner', 'other-doc', '2026-10-02T00:00:00Z'),
        review('latest', 'l2-doc', '2026-10-03T00:00:00Z'),
      ],
    );
    const l2 = result.units.filter((unit) => unit.stableId === 'l2-shared');
    expect(l2).toHaveLength(2);
    expect(l2.find((unit) => unit.documentId === 'l2-doc')?.title).toBe(
      'latest',
    );
    expect(l2.find((unit) => unit.documentId === 'other-doc')?.title).toBe(
      'another-owner',
    );
  });

  it('does not repeat an approved L2 review already represented by a current graph owner', () => {
    const result = buildAuthorOutlineGraphProjection(
      {
        snapshot: { id: 'active' },
        nodes: [
          {
            node_id: 'outline:doc-l2:stable-l2',
            kind: 'outline',
            status: 'APPROVED',
            label: 'L2 source',
            subtype: 'arc',
            provenance_json: {
              source: 'cloud-outline-current',
              documentId: 'doc-l2',
            },
            data_json: {
              stableId: 'stable-l2',
              documentId: 'doc-l2',
              resolutionLevel: 2,
            },
          },
        ],
      },
      [
        {
          syncId: 'doc-l2-sync',
          cloudId: 'doc-l2',
          subtype: 'ARC_OUTLINE',
          status: 'APPROVED',
          deleted: false,
          contentJson: {
            resolutionLevel: 3,
            outlineUnits: [
              { stableId: 'current-l3', title: 'Current L3', order: 1 },
            ],
          },
        },
      ],
      [
        {
          id: 'review-l2',
          status: 'APPROVED',
          targetId: 'doc-l2',
          proposalOutline: {
            versionId: 'previous',
            versionStatus: 'APPROVED',
            resolutionLevel: 2,
            outlineUnits: [
              { stableId: 'stable-l2', title: 'L2 source', order: 1 },
            ],
          },
        },
      ],
    );
    expect(
      result.units.filter((unit) => unit.stableId === 'stable-l2'),
    ).toHaveLength(1);
    expect(
      result.units.find((unit) => unit.stableId === 'stable-l2')?.graphNodeId,
    ).toBe('outline:doc-l2:stable-l2');
  });
});
