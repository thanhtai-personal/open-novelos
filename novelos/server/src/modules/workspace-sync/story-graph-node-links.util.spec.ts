import { deriveGraphRelations } from '@server/root/modules/workspace-sync/story-graph-node-links.util';
import { StoryGraphReadPlannerService } from '@server/root/modules/story-workflow/story-graph-read-planner.service';

type GraphNodeFixture = {
  node_id: string;
  kind: string;
  provenance_json?: Record<string, unknown>;
  data_json: Record<string, unknown> & {
    references?: Array<{ type: string; graphNodeId: string }>;
  };
};

describe('node-owned story graph relations', () => {
  it('keeps a canon reference to a character collection typed as canon', () => {
    const result = deriveGraphRelations(
      [
        { node_id: 'outline-1', kind: 'outline', data_json: {} },
        {
          node_id: 'collection-1',
          kind: 'character-collection',
          data_json: {},
        },
      ],
      [
        {
          edge_id: 'canon-link',
          kind: 'outline_links_canon',
          from_node_id: 'outline-1',
          to_node_id: 'collection-1',
          scope: 'outline',
          role: 'canon',
          data_json: {},
        },
      ],
    );
    expect(result.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'outline_links_canon',
          from_node_id: 'outline-1',
          to_node_id: 'collection-1',
        }),
      ]),
    );
    expect(
      result.edges.some((edge) => edge.kind === 'outline_character_appears'),
    ).toBe(false);
  });

  it('derives exact L1 and L2 reference counts, lineage, and sequence without duplicate edges', async () => {
    const canonIds = Array.from(
      { length: 15 },
      (_, index) => `owner:document:canon-${index}`,
    );
    const resources = Array.from({ length: 20 }, (_, index) => ({
      type: (['CHARACTER', 'MOTIF', 'IDEA', 'SKILL'] as const)[
        Math.floor(index / 5)
      ],
      id: `owner:${(['entity', 'motif', 'idea', 'skill'] as const)[Math.floor(index / 5)]}:resource-${index}`,
    }));
    const nodes: GraphNodeFixture[] = [
      {
        node_id: 'outline:l1:l1-a',
        kind: 'outline',
        provenance_json: { versionId: 'l1-version' },
        data_json: {
          next: 'outline:l1:l1-b',
          canons: canonIds,
          references: canonIds.map((id) => ({
            type: 'CANON',
            graphNodeId: id,
          })),
        },
      },
      {
        node_id: 'outline:l1:l1-b',
        kind: 'outline',
        provenance_json: { versionId: 'l1-version' },
        data_json: { next: null },
      },
      {
        node_id: 'outline:l2:l2-a',
        kind: 'outline',
        provenance_json: { versionId: 'l2-version' },
        data_json: {
          next: null,
          characters: resources.slice(0, 5).map(({ id }) => id),
          motifs: resources.slice(5, 10).map(({ id }) => id),
          resources: resources.slice(10).map(({ id }) => id),
          links: {
            [JSON.stringify([
              'outline_refines_parent',
              'outline',
              'semantic-refinement',
            ])]: ['outline:l1:l1-a'],
          },
          references: resources.map(({ type, id }) => ({
            type,
            graphNodeId: id,
          })),
        },
      },
      ...canonIds.map((node_id) => ({
        node_id,
        kind: 'canon',
        data_json: {},
        provenance_json: {},
      })),
      ...resources.map(({ type, id }) => ({
        node_id: id,
        kind: type === 'CHARACTER' ? 'character' : type.toLowerCase(),
        data_json: {},
        provenance_json: {},
      })),
    ];
    const active = deriveGraphRelations(nodes);
    const planner = new StoryGraphReadPlannerService({
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-1' },
        ...active,
      }),
    } as never);
    const l1 = await planner.auditOutlineReferences(
      'project',
      'l1',
      'l1-version',
      [
        {
          stableId: 'l1-a',
          references: nodes[0].data_json.references,
        },
      ],
    );
    const l2 = await planner.auditOutlineReferences(
      'project',
      'l2',
      'l2-version',
      [
        {
          stableId: 'l2-a',
          references: nodes[2].data_json.references,
        },
      ],
    );
    expect(l1).toMatchObject({
      expectedCount: 15,
      projectedCount: 15,
      issueCount: 0,
    });
    expect(l2).toMatchObject({
      expectedCount: 20,
      projectedCount: 20,
      issueCount: 0,
    });
    expect(active.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'sequence_next',
          from_node_id: 'outline:l1:l1-a',
          to_node_id: 'outline:l1:l1-b',
        }),
        expect.objectContaining({
          kind: 'outline_refines_parent',
          from_node_id: 'outline:l2:l2-a',
          to_node_id: 'outline:l1:l1-a',
        }),
      ]),
    );
    expect(
      active.edges.filter(
        (edge) =>
          edge.from_node_id === 'outline:l2:l2-a' &&
          canonIds.includes(edge.to_node_id),
      ),
    ).toHaveLength(0);
    expect(new Set(active.edges.map((edge) => edge.edge_id)).size).toBe(
      active.edges.length,
    );
  });

  it('derives visual edges from node IDs and imports old edge rows only when a field is missing', () => {
    const result = deriveGraphRelations(
      [
        {
          node_id: 'O1',
          kind: 'outline',
          data_json: { next: null, canons: ['CANON'] },
        },
        { node_id: 'O2', kind: 'outline', data_json: {} },
        { node_id: 'CANON', kind: 'canon', data_json: {} },
      ],
      [
        {
          edge_id: 'old',
          kind: 'sequence_next',
          from_node_id: 'O1',
          to_node_id: 'O2',
          scope: 'outline',
          role: null,
          data_json: {},
        },
      ],
    );
    expect(
      (result.nodes[0].data_json as Record<string, unknown>).next,
    ).toBeNull();
    expect(result.edges.some((edge) => edge.kind === 'sequence_next')).toBe(
      false,
    );
    expect(
      result.edges.some(
        (edge) =>
          edge.kind === 'outline_links_canon' && edge.to_node_id === 'CANON',
      ),
    ).toBe(true);
  });
  it('does not project cross-document outline successors', () => {
    const nodes = [
      {
        node_id: 'outline:doc-a:last',
        kind: 'outline',
        data_json: {
          documentId: 'doc-a',
          parentId: null,
          next: 'outline:doc-b:first',
        },
      },
      {
        node_id: 'outline:doc-b:first',
        kind: 'outline',
        data_json: {
          documentId: 'doc-b',
          parentId: null,
          next: 'outline:doc-b:second',
        },
      },
      {
        node_id: 'outline:doc-b:second',
        kind: 'outline',
        data_json: {
          documentId: 'doc-b',
          parentId: null,
          next: null,
        },
      },
    ];
    const graph = deriveGraphRelations(nodes);
    expect(
      (graph.nodes[0].data_json as Record<string, unknown>).next,
    ).toBeNull();
    expect(graph.edges.filter((edge) => edge.kind === 'sequence_next')).toEqual(
      [
        expect.objectContaining({
          from_node_id: 'outline:doc-b:first',
          to_node_id: 'outline:doc-b:second',
        }),
      ],
    );
  });
});
