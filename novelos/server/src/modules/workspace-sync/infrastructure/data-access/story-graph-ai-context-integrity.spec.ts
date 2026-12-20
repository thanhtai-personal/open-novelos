import {
  StoryGraphProjectionDataAccess,
  type StoryGraphNodeRow,
  type StoryGraphEdgeRow,
  type StoryGraphSnapshotRow,
} from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';

describe('AI Context Integrity: graph reads and metadata-only sync preflight', () => {
  const projectId = 'project-1';

  function fixture(version: number) {
    const nodes: StoryGraphNodeRow[] = Array.from({ length: 1002 }, (_, i) => ({
      node_id: `node-${String(i).padStart(4, '0')}`,
      kind:
        i === 0
          ? 'canon'
          : i === 1
            ? 'outline'
            : i === 2
              ? 'chapter'
              : i === 3
                ? 'skill'
                : 'world',
      subtype: i === 0 ? 'world-law' : 'source',
      label: `Owner ${i}`,
      status: 'APPROVED',
      provenance_json: { source: 'novelos', sourcePath: `canon/owner-${i}.md` },
      data_json: {
        contentMd: `Current source v${version} for ${i}`,
        links: {},
      },
    }));
    const edges: StoryGraphEdgeRow[] = [
      {
        edge_id: 'canon-to-outline',
        kind: 'constrains',
        from_node_id: 'node-0000',
        to_node_id: 'node-0001',
        scope: 'project',
        role: 'context',
        data_json: { canonVersion: version, intentional: true },
      },
      {
        edge_id: 'outline-to-chapter',
        kind: 'realized_by',
        from_node_id: 'node-0001',
        to_node_id: 'node-0002',
        scope: 'project',
        role: 'chapter',
        data_json: { version },
      },
      {
        edge_id: 'skill-to-chapter',
        kind: 'skill_used',
        from_node_id: 'node-0003',
        to_node_id: 'node-0002',
        scope: 'global',
        role: 'craft',
        data_json: { version },
      },
    ];
    for (const edge of edges) {
      const source = nodes.find((node) => node.node_id === edge.from_node_id);
      if (!source) continue;
      const data = source.data_json as Record<string, unknown>;
      source.data_json = {
        ...data,
        links: {
          ...(data.links as Record<string, unknown>),
          [JSON.stringify([edge.kind, edge.scope, edge.role])]: [
            edge.to_node_id,
          ],
        },
        linkDetails: {
          ...(data.linkDetails as Record<string, unknown> | undefined),
          [JSON.stringify([edge.kind, edge.to_node_id])]: edge.data_json,
        },
      };
    }
    const snapshot: StoryGraphSnapshotRow = {
      id: `snapshot-v${version}`,
      project_id: projectId,
      status: 'ACTIVE',
      version_kind: 'WORKING',
      schema_version: 'story-graph/v1',
      generated_at: '2026-10-14T00:00:00.000Z',
      source_knowledge_version: `kv_${version}`,
      content_hash: `hash-v${version}`,
      expected_node_count: nodes.length,
      expected_edge_count: edges.length,
      view_metadata_json: { coverage: { indexedSourceFiles: nodes.length } },
      activated_at: '2026-10-14T00:00:00.000Z',
      version_number: version,
    };
    return { snapshot, nodes, edges };
  }

  it('keeps every canon/outline/chapter/skill node, edge and JSON field across a metadata probe and after new activation', async () => {
    const revisions = { 1: fixture(1), 2: fixture(2) };
    let activeVersion: 1 | 2 = 1;
    const accessedTables: string[] = [];
    const selections: Array<{ table: string; columns: string }> = [];
    const from = jest.fn().mockImplementation((table: string) => {
      accessedTables.push(table);
      const query = {
        select: jest.fn().mockImplementation((columns: string) => {
          selections.push({ table, columns });
          return query;
        }),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockImplementation(() => {
          const snapshot = revisions[activeVersion].snapshot;
          return Promise.resolve({
            data:
              selections.at(-1)?.columns === 'id,content_hash'
                ? { id: snapshot.id, content_hash: snapshot.content_hash }
                : snapshot,
            error: null,
          });
        }),
      };
      return query;
    });
    const rpc = jest
      .fn()
      .mockImplementation(
        (_functionName: string, args: { p_snapshot_id: string }) => {
          const selectedVersion = args.p_snapshot_id.endsWith('v1') ? 1 : 2;
          const rows = revisions[selectedVersion].nodes;
          const query = {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            order: jest.fn().mockReturnThis(),
            range: jest.fn().mockImplementation((start: number, end: number) =>
              Promise.resolve({
                data: rows.slice(start, end + 1),
                error: null,
              }),
            ),
          };
          return query;
        },
      );
    const client = { from, rpc };
    const access = new StoryGraphProjectionDataAccess({
      createServiceRoleClient: () => client,
    } as never);

    const baseline = await access.readActive(projectId);
    expect(baseline?.nodes).toHaveLength(1002);
    expect(baseline?.edges).toHaveLength(3);
    expect(baseline?.nodes.slice(0, 4).map((node) => node.kind)).toEqual([
      'canon',
      'outline',
      'chapter',
      'skill',
    ]);
    expect(baseline?.nodes[1001].data_json).toEqual(
      revisions[1].nodes[1001].data_json,
    );
    expect(baseline?.edges[0].data_json).toEqual({
      canonVersion: 1,
      intentional: true,
    });

    accessedTables.length = 0;
    selections.length = 0;
    await expect(access.readActiveMetadata(projectId)).resolves.toEqual({
      snapshotId: 'snapshot-v1',
      contentHash: 'hash-v1',
    });
    expect(accessedTables).toEqual(['story_graph_snapshots']);
    expect(selections).toEqual([
      {
        table: 'story_graph_snapshots',
        columns: 'id,content_hash',
      },
    ]);

    // Hash preflight cannot mutate or replace the author/AI full-graph read path.
    expect(await access.readActive(projectId)).toEqual(baseline);
    activeVersion = 2; // A new Cloud graph snapshot was activated.
    expect(await access.readActiveMetadata(projectId)).toEqual({
      snapshotId: 'snapshot-v2',
      contentHash: 'hash-v2',
    });
    const updated = await access.readActive(projectId);
    expect(updated?.nodes).toHaveLength(1002);
    expect(updated?.edges).toHaveLength(3);
    expect(updated?.snapshot.source_knowledge_version).toBe('kv_2');
    expect(updated?.nodes[0].data_json).toEqual(
      revisions[2].nodes[0].data_json,
    );
    expect(updated?.nodes[1001].data_json).toEqual(
      revisions[2].nodes[1001].data_json,
    );
    expect(updated?.edges[0].data_json).toEqual({
      canonVersion: 2,
      intentional: true,
    });
    expect(updated).not.toEqual(baseline);
  });
});
