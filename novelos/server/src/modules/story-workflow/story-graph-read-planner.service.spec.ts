import { StoryGraphReadPlannerService } from '@server/root/modules/story-workflow/story-graph-read-planner.service';

function document(id: string, sourcePath: string) {
  return {
    document: {
      id,
      sync_revision: 3,
      document_type: sourcePath.startsWith('outlines/')
        ? 'ARC_OUTLINE'
        : 'CANON',
      metadata_json: { sourcePath },
    },
    version: {
      id: `${id}-version`,
      version_number: 1,
      status: 'APPROVED',
      content_md: '',
      content_json: null,
    },
  };
}

describe('StoryGraphReadPlannerService', () => {
  it('audits declared references against the current projected edge and reports gaps', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-1', source_knowledge_version: 'kv_4' },
        nodes: [
          {
            node_id: 'outline:outline-1:arc-a',
            kind: 'outline',
            provenance_json: { versionId: 'version-1' },
          },
          {
            node_id: 'owner:document:canon-1',
            kind: 'canon',
            provenance_json: {},
          },
          {
            node_id: 'owner:document:canon-2',
            kind: 'canon',
            provenance_json: {},
          },
        ],
        edges: [
          {
            from_node_id: 'outline:outline-1:arc-a',
            to_node_id: 'owner:document:canon-1',
            kind: 'outline_links_canon',
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);
    const audit = await planner.auditOutlineReferences(
      'project-1',
      'outline-1',
      'version-1',
      [
        {
          stableId: 'arc-a',
          references: [
            { type: 'CANON', ownerId: 'canon-1' },
            { type: 'CANON', ownerId: 'canon-2' },
            {
              type: 'CANON',
              ownerId: 'canon-3',
              resolutionState: 'UNVERIFIED',
            },
          ],
        },
      ],
    );
    expect(audit).toMatchObject({
      status: 'ACTIVE',
      expectedCount: 2,
      projectedCount: 1,
      issueCount: 2,
      issues: [
        {
          code: 'MISSING_PROJECTED_EDGE',
          stableId: 'arc-a',
          referenceIndex: 1,
        },
        { code: 'REFERENCE_UNVERIFIED', stableId: 'arc-a', referenceIndex: 2 },
      ],
    });
  });

  it('resolves an imported chapter owner as a typed outline source', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'import-snapshot', source_knowledge_version: 'kv_8' },
        nodes: [
          {
            node_id: 'owner:document:chapter-owner',
            kind: 'chapter',
            subtype: 'CHAPTER',
            label: 'Chapter 1',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'imports/chapters/chapter-0001.md' },
            data_json: { ownerId: 'chapter-owner', ownerType: 'DOCUMENT' },
          },
        ],
        edges: [],
      }),
    };
    const chapter = document(
      'chapter-owner',
      'imports/chapters/chapter-0001.md',
    );
    chapter.document.document_type = 'CHAPTER';
    const planner = new StoryGraphReadPlannerService(graph as never);
    await expect(
      planner.resolveOutlineReferences('project-1', {
        references: [{ type: 'CHAPTER_SOURCE', ownerId: 'chapter-owner' }],
        documents: [chapter] as never,
        entities: [],
      }),
    ).resolves.toMatchObject({
      issues: [],
      references: [
        {
          type: 'CHAPTER_SOURCE',
          graphNodeId: 'owner:document:chapter-owner',
          ownerId: 'chapter-owner',
          ownerType: 'DOCUMENT',
          targetKind: 'chapter',
          ownerVersionId: 'chapter-owner-version',
        },
      ],
    });
  });

  it('resolves a current document owner into its active source graph node', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-links', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'SRC--characters--hero',
            kind: 'character',
            subtype: 'character',
            label: 'Hero',
            status: 'CURRENT',
            provenance_json: {},
            data_json: { sourceRef: 'characters/hero.md' },
          },
        ],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    await expect(
      planner.resolveOutlineReferences('project-1', {
        references: [{ type: 'CHARACTER', ownerId: 'hero-owner' }],
        documents: [document('hero-owner', 'characters/hero.md')] as never,
        entities: [],
      }),
    ).resolves.toEqual({
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-links',
      references: [
        {
          type: 'CHARACTER',
          id: 'SRC--characters--hero',
          graphNodeId: 'SRC--characters--hero',
          graphSnapshotId: 'snapshot-links',
          ownerId: 'hero-owner',
          ownerType: 'DOCUMENT',
          ownerSourcePath: 'characters/hero.md',
          ownerVersionId: 'hero-owner-version',
          ownerRevision: 3,
          targetKind: 'character',
        },
      ],
      issues: [],
    });
  });

  it('rejects deleted, stale, and ownerless outline references', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-links', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'canon-retired',
            kind: 'canon',
            subtype: 'canon',
            label: 'Old canon',
            status: 'STALE',
            provenance_json: { sourceFile: 'canon/old.md' },
            data_json: {},
          },
        ],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.resolveOutlineReferences('project-1', {
      references: [
        { type: 'CANON', id: 'canon-retired' },
        { type: 'CHARACTER', ownerId: 'deleted-owner' },
      ],
      documents: [],
      entities: [],
    });

    expect(result.references).toEqual([]);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'GRAPH_REFERENCE_INACTIVE',
          referenceIndex: 0,
        }),
        expect.objectContaining({
          code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
          referenceIndex: 1,
        }),
      ]),
    );
  });

  it('rejects a graph node paired with a different current owner', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-links', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'canon-a',
            kind: 'canon',
            subtype: 'canon',
            label: 'Canon A',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/a.md' },
            data_json: {},
          },
        ],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.resolveOutlineReferences('project-1', {
      references: [
        { type: 'CANON', graphNodeId: 'canon-a', ownerId: 'owner-b' },
      ],
      documents: [document('owner-b', 'canon/b.md')] as never,
      entities: [],
    });

    expect(result.references).toEqual([]);
    expect(result.issues).toEqual([
      expect.objectContaining({ code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND' }),
    ]);
  });

  it('resolves an active motif resource ID without treating it as a canon owner', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-links', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'cloud-resource:motif:motif-sync',
            kind: 'motif',
            subtype: 'MYSTERY',
            label: 'Sealed promise',
            status: 'ACTIVE',
            provenance_json: {
              sourceFile: 'motifs/sealed-promise.md',
              resourceId: 'motif-resource-id',
            },
            data_json: {
              resourceId: 'motif-resource-id',
              syncId: 'motif-sync',
            },
          },
        ],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    await expect(
      planner.resolveOutlineReferences('project-1', {
        references: [{ type: 'MOTIF', resourceId: 'motif-resource-id' }],
        documents: [],
        entities: [],
      }),
    ).resolves.toMatchObject({
      issues: [],
      references: [
        {
          graphNodeId: 'cloud-resource:motif:motif-sync',
          targetKind: 'motif',
          resourceId: 'motif-resource-id',
          ownerSourcePath: 'motifs/sealed-promise.md',
        },
      ],
    });
  });

  it('rejects a canon-like graph node whose database owner was deleted', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-links', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'canon-orphan',
            kind: 'canon',
            subtype: 'canon',
            label: 'Orphan',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/orphan.md' },
            data_json: {},
          },
        ],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.resolveOutlineReferences('project-1', {
      references: [{ type: 'CANON', graphNodeId: 'canon-orphan' }],
      documents: [],
      entities: [],
    });

    expect(result.references).toEqual([]);
    expect(result.issues).toEqual([
      expect.objectContaining({ code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND' }),
    ]);
  });

  it('returns linked motif resources for the next outline or chapter context', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: {
          id: 'snapshot-resources',
          source_knowledge_version: 'kv_7',
        },
        nodes: [
          {
            node_id: 'outline-1',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'outlines/arc.md' },
            data_json: { stableId: 'arc-1' },
          },
          {
            node_id: 'motif-1',
            kind: 'motif',
            subtype: 'MYSTERY',
            label: 'Sealed promise',
            status: 'ACTIVE',
            provenance_json: {
              sourceFile: 'motifs/sealed-promise.md',
              resourceId: 'motif-resource-id',
            },
            data_json: { resourceId: 'motif-resource-id' },
          },
        ],
        edges: [
          {
            edge_id: 'outline-motif',
            kind: 'outline_uses_resource',
            from_node_id: 'outline-1',
            to_node_id: 'motif-1',
            scope: 'outline',
            role: 'motif',
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    await expect(
      planner.plan('project-1', {
        anchorNodeIds: ['outline-1'],
        documents: [document('outline-owner', 'outlines/arc.md')] as never,
        entities: [],
      }),
    ).resolves.toMatchObject({
      requiredEdgeIds: ['outline-motif'],
      requiredOwners: [],
      requiredResources: [
        {
          graphNodeId: 'motif-1',
          kind: 'motif',
          resourceId: 'motif-resource-id',
          sourcePath: 'motifs/sealed-promise.md',
        },
      ],
      unresolvedRequiredSourcePaths: [],
    });
  });

  it('requires canon/context links and recommends structural neighbours', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-7', source_knowledge_version: 'kv_7' },
        nodes: [
          {
            node_id: 'outline-1',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc 1',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'outlines/l2.md' },
            data_json: { stableId: 'arc-1' },
          },
          {
            node_id: 'outline-2',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc 2',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'outlines/l2-next.md' },
            data_json: { stableId: 'arc-2' },
          },
          {
            node_id: 'canon-a',
            kind: 'canon',
            subtype: 'canon',
            label: 'Canon A',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/a.md' },
            data_json: {},
          },
          {
            node_id: 'semantic-event',
            kind: 'canon',
            subtype: 'semantic-rule',
            label: 'Event',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'story-graph/nodes/event.json' },
            data_json: { ownerSources: ['canon/b.md'] },
          },
          {
            node_id: 'canon-b',
            kind: 'canon',
            subtype: 'canon',
            label: 'Canon B',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/b.md' },
            data_json: {},
          },
        ],
        edges: [
          {
            edge_id: 'outline-canon',
            kind: 'outline_links_canon',
            from_node_id: 'outline-1',
            to_node_id: 'canon-a',
            scope: 'outline',
            role: 'canon',
            data_json: {},
          },
          {
            edge_id: 'context-event',
            kind: 'awakens_in_chapter',
            from_node_id: 'semantic-event',
            to_node_id: 'outline-1',
            scope: null,
            role: null,
            data_json: { context: true },
          },
          {
            edge_id: 'semantic-owner',
            kind: 'semantic_owner_source',
            from_node_id: 'semantic-event',
            to_node_id: 'canon-b',
            scope: null,
            role: 'provenance',
            data_json: {},
          },
          {
            edge_id: 'next',
            kind: 'sequence_next',
            from_node_id: 'outline-1',
            to_node_id: 'outline-2',
            scope: 'outline',
            role: null,
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorNodeIds: ['outline-1'],
      documents: [
        document('outline-owner', 'outlines/l2.md'),
        document('next-outline-owner', 'outlines/l2-next.md'),
        document('owner-a', 'canon/a.md'),
        document('owner-b', 'canon/b.md'),
      ] as never,
      entities: [],
    });

    expect(result).toMatchObject({
      policyVersion: 1,
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-7',
      anchorNodeIds: ['outline-1'],
      requiredEdgeIds: ['context-event', 'outline-canon', 'semantic-owner'],
      requiredOwners: [
        { ownerId: 'owner-a', sourcePath: 'canon/a.md' },
        { ownerId: 'owner-b', sourcePath: 'canon/b.md' },
      ],
      primaryOwners: [{ ownerId: 'owner-a', sourcePath: 'canon/a.md' }],
      recommendedOwners: [
        { ownerId: 'next-outline-owner', sourcePath: 'outlines/l2-next.md' },
      ],
      unresolvedRequiredSourcePaths: [],
    });
    expect(result.requiredOwners).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ownerId: 'next-outline-owner' }),
      ]),
    );
  });

  it('does not turn transitive canon references into default reads', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: {
          id: 'snapshot-linked-first',
          source_knowledge_version: 'kv_10',
        },
        nodes: [
          {
            node_id: 'outline-1',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc',
            status: 'CURRENT',
            provenance_json: {},
            data_json: { stableId: 'arc-1' },
          },
          {
            node_id: 'canon-direct',
            kind: 'canon',
            subtype: 'canon',
            label: 'Direct',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/direct.md' },
            data_json: {},
          },
          {
            node_id: 'canon-transitive',
            kind: 'canon',
            subtype: 'canon',
            label: 'Transitive',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/transitive.md' },
            data_json: {},
          },
        ],
        edges: [
          {
            edge_id: 'outline-direct',
            kind: 'outline_links_canon',
            from_node_id: 'outline-1',
            to_node_id: 'canon-direct',
            scope: 'outline',
            role: 'canon',
            data_json: {},
          },
          {
            edge_id: 'canon-chain',
            kind: 'references',
            from_node_id: 'canon-direct',
            to_node_id: 'canon-transitive',
            scope: null,
            role: null,
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorNodeIds: ['outline-1'],
      documents: [
        document('owner-direct', 'canon/direct.md'),
        document('owner-transitive', 'canon/transitive.md'),
      ] as never,
      entities: [],
    });

    expect(result.requiredEdgeIds).toEqual(['outline-direct']);
    expect(result.requiredOwners).toEqual([
      expect.objectContaining({ ownerId: 'owner-direct' }),
    ]);
    expect(result.primaryOwners).toEqual([
      expect.objectContaining({ ownerId: 'owner-direct' }),
    ]);
  });

  it('resolves anchors from stable IDs and reports unowned required sources', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-8', source_knowledge_version: 'kv_8' },
        nodes: [
          {
            node_id: 'cloud-outline:1',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc',
            status: 'CURRENT',
            provenance_json: {},
            data_json: { stableId: 'arc-stable' },
          },
          {
            node_id: 'missing-owner',
            kind: 'canon',
            subtype: 'canon',
            label: 'Missing',
            status: 'CURRENT',
            provenance_json: { sourceFile: 'canon/missing.md' },
            data_json: {},
          },
        ],
        edges: [
          {
            edge_id: 'required-reference',
            kind: 'references',
            from_node_id: 'cloud-outline:1',
            to_node_id: 'missing-owner',
            scope: null,
            role: null,
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorStableIds: ['arc-stable'],
      documents: [],
      entities: [],
    });

    expect(result.anchorNodeIds).toEqual(['cloud-outline:1']);
    expect(result.unresolvedRequiredSourcePaths).toEqual(['canon/missing.md']);
    expect(result.coverageComplete).toBe(false);
  });

  it('bounds mandatory owner reads and defers the overflow', async () => {
    const linkedNodes = Array.from({ length: 20 }, (_, index) => ({
      node_id: `canon-${index}`,
      kind: 'canon',
      subtype: 'canon',
      label: `Canon ${index}`,
      status: 'CURRENT',
      provenance_json: { sourceFile: `canon/${index}.md` },
      data_json: {},
    }));
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-9', source_knowledge_version: 'kv_9' },
        nodes: [
          {
            node_id: 'outline-1',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc',
            status: 'CURRENT',
            provenance_json: {},
            data_json: { stableId: 'arc-1' },
          },
          ...linkedNodes,
        ],
        edges: linkedNodes.map((node, index) => ({
          edge_id: `required-${index}`,
          kind: 'outline_links_canon',
          from_node_id: 'outline-1',
          to_node_id: node.node_id,
          scope: 'outline',
          role: 'canon',
          data_json: {},
        })),
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorNodeIds: ['outline-1'],
      documents: linkedNodes.map((_, index) =>
        document(`owner-${index}`, `canon/${index}.md`),
      ) as never,
      entities: [],
    });

    expect(result.requiredOwners).toHaveLength(16);
    expect(result.deferredNodeCount).toBeGreaterThanOrEqual(4);
  });

  it('inherits canon retrieval through L3 to L2 lineage without copying parent resource or character links', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-lineage', source_knowledge_version: 'kv_11' },
        nodes: [
          {
            node_id: 'l2',
            kind: 'outline',
            subtype: 'arc',
            label: 'L2',
            status: 'APPROVED',
            provenance_json: {},
            data_json: { stableId: 'l2' },
          },
          {
            node_id: 'l3',
            kind: 'outline',
            subtype: 'sequence',
            label: 'L3',
            status: 'APPROVED',
            provenance_json: {},
            data_json: { stableId: 'l3' },
          },
          {
            node_id: 'canon-parent',
            kind: 'canon',
            subtype: 'CANON',
            label: 'Parent canon',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'canon/parent.md' },
            data_json: {},
          },
          {
            node_id: 'motif-parent',
            kind: 'motif',
            subtype: 'MOTIF',
            label: 'Parent motif',
            status: 'ACTIVE',
            provenance_json: { resourceId: 'motif-parent-id' },
            data_json: {},
          },
          {
            node_id: 'character-parent',
            kind: 'character',
            subtype: 'CHARACTER',
            label: 'Parent character',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'characters/parent.md' },
            data_json: {},
          },
          {
            node_id: 'canon-child',
            kind: 'canon',
            subtype: 'CANON',
            label: 'Child canon',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'canon/child.md' },
            data_json: {},
          },
        ],
        edges: [
          {
            edge_id: 'lineage',
            kind: 'outline_refines_parent',
            from_node_id: 'l3',
            to_node_id: 'l2',
            scope: 'outline',
            role: 'semantic-refinement',
            data_json: {},
          },
          {
            edge_id: 'parent-canon',
            kind: 'outline_links_canon',
            from_node_id: 'l2',
            to_node_id: 'canon-parent',
            scope: 'outline',
            role: 'canon',
            data_json: {},
          },
          {
            edge_id: 'parent-motif',
            kind: 'outline_uses_resource',
            from_node_id: 'l2',
            to_node_id: 'motif-parent',
            scope: 'outline',
            role: 'motif',
            data_json: {},
          },
          {
            edge_id: 'parent-character',
            kind: 'outline_character_appears',
            from_node_id: 'l2',
            to_node_id: 'character-parent',
            scope: 'outline',
            role: 'character',
            data_json: {},
          },
          {
            edge_id: 'child-canon',
            kind: 'outline_links_canon',
            from_node_id: 'l3',
            to_node_id: 'canon-child',
            scope: 'outline',
            role: 'canon',
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorNodeIds: ['l3'],
      documents: [
        document('parent-canon-owner', 'canon/parent.md'),
        document('child-canon-owner', 'canon/child.md'),
        document('parent-character-owner', 'characters/parent.md'),
      ] as never,
      entities: [],
    });

    expect(result.requiredEdgeIds).toEqual(
      expect.arrayContaining(['lineage', 'parent-canon', 'child-canon']),
    );
    expect(result.requiredOwners).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourcePath: 'canon/parent.md' }),
        expect.objectContaining({ sourcePath: 'canon/child.md' }),
      ]),
    );
    expect(result.requiredResources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ graphNodeId: 'motif-parent' }),
      ]),
    );
    expect(result.requiredOwners).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sourcePath: 'characters/parent.md' }),
      ]),
    );
  });

  it('loads only characters explicitly marked as appearing in the anchored outline node', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: {
          id: 'snapshot-character',
          source_knowledge_version: 'kv_12',
        },
        nodes: [
          {
            node_id: 'outline',
            kind: 'outline',
            subtype: 'arc',
            label: 'Arc',
            status: 'APPROVED',
            provenance_json: {},
            data_json: { stableId: 'arc' },
          },
          {
            node_id: 'hero',
            kind: 'character',
            subtype: 'CHARACTER',
            label: 'Hero',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'characters/hero.md' },
            data_json: {},
          },
          {
            node_id: 'advisor',
            kind: 'character',
            subtype: 'CHARACTER',
            label: 'Advisor',
            status: 'APPROVED',
            provenance_json: { sourceFile: 'characters/advisor.md' },
            data_json: {},
          },
        ],
        edges: [
          {
            edge_id: 'hero-appears',
            kind: 'outline_character_appears',
            from_node_id: 'outline',
            to_node_id: 'hero',
            scope: 'outline',
            role: 'character',
            data_json: {},
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);

    const result = await planner.plan('project-1', {
      anchorNodeIds: ['outline'],
      documents: [
        document('hero-owner', 'characters/hero.md'),
        document('advisor-owner', 'characters/advisor.md'),
      ] as never,
      entities: [],
    });

    expect(result.requiredOwners).toEqual([
      expect.objectContaining({ sourcePath: 'characters/hero.md' }),
    ]);
  });

  it('reports an unavailable Graph as NOT PASS even when the legacy count is zero', async () => {
    const graph = { readActive: jest.fn().mockResolvedValue(null) };
    const planner = new StoryGraphReadPlannerService(graph as never);
    const audit = await planner.auditOutlineReferences(
      'project-1',
      'outline-1',
      'version-1',
      [
        {
          stableId: 'arc-a',
          references: [{ type: 'CANON', ownerId: 'canon-1' }],
        },
      ],
    );
    expect(audit).toMatchObject({
      status: 'GRAPH_UNAVAILABLE',
      expectedCount: 1,
      projectedCount: 0,
      issueCount: 1,
      integrity: {
        status: 'GRAPH_UNAVAILABLE',
        graphSnapshotId: null,
        totalExpected: 1,
        totalProjected: 0,
        complete: false,
        issuesByRelation: {
          outline_links_canon: { expected: 1, projected: 0, issues: 1 },
        },
      },
    });
    expect(audit.issues[0].code).toBe('GRAPH_UNAVAILABLE');
    expect(audit.integrity.issues[0].code).toBe('GRAPH_UNAVAILABLE');
  });

  it('retains confirmed relation evidence while reporting an older Graph snapshot as stale', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'old-graph', source_knowledge_version: 'kv_9' },
        nodes: [
          {
            node_id: 'outline:outline-1:arc-a',
            provenance_json: { versionId: 'version-1' },
          },
          { node_id: 'owner:document:canon-1', status: 'APPROVED' },
        ],
        edges: [
          {
            from_node_id: 'outline:outline-1:arc-a',
            to_node_id: 'owner:document:canon-1',
            kind: 'outline_links_canon',
          },
        ],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);
    const units = [
      {
        stableId: 'arc-a',
        references: [{ type: 'CANON', ownerId: 'canon-1' }],
      },
    ];
    const stale = await planner.auditOutlineReferences(
      'project-1',
      'outline-1',
      'version-1',
      units,
      'kv_10',
    );
    expect(stale.integrity).toMatchObject({
      status: 'PARTIAL',
      graphKnowledgeVersion: 'kv_9',
      sourceKnowledgeVersion: 'kv_10',
      totalProjected: 1,
      complete: false,
    });
    expect(stale.issues[0].code).toBe('GRAPH_STALE');

    const current = await planner.auditOutlineReferences(
      'project-1',
      'outline-1',
      'version-1',
      units,
      'kv_9',
    );
    expect(current.integrity).toMatchObject({
      status: 'PARTIAL',
      totalProjected: 1,
      complete: false,
      scope: 'OUTLINE_REFERENCES_ONLY',
    });
    expect(current.issueCount).toBe(0);
  });

  it('distinguishes unresolved sources from checked references', async () => {
    const graph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'current-graph', source_knowledge_version: 'kv_10' },
        nodes: [],
        edges: [],
      }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);
    const audit = await planner.auditOutlineReferences(
      'project-1',
      'outline-1',
      'version-1',
      [
        {
          stableId: 'arc-a',
          references: [
            {
              type: 'MOTIF',
              ownerId: 'motif-1',
              resolutionState: 'UNVERIFIED',
            },
          ],
        },
      ],
      'kv_10',
    );
    expect(audit).toMatchObject({
      expectedCount: 0,
      projectedCount: 0,
      issueCount: 1,
      integrity: {
        status: 'SOURCE_UNRESOLVED',
        totalExpected: 1,
        totalProjected: 0,
        complete: false,
      },
    });
    expect(audit.integrity.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'SOURCE_UNVERIFIED',
          relation: 'outline_uses_resource',
        }),
      ]),
    );
  });

  it('never marks unavailable or unfound read-plan anchors as covered', async () => {
    const graph = {
      readActive: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          snapshot: { id: 'current-graph', source_knowledge_version: 'kv_10' },
          nodes: [],
          edges: [],
        }),
    };
    const planner = new StoryGraphReadPlannerService(graph as never);
    const input = { anchorNodeIds: ['missing'], documents: [], entities: [] };
    const unavailable = await planner.plan('project-1', input);
    const missing = await planner.plan('project-1', input);
    expect(unavailable).toMatchObject({
      status: 'GRAPH_UNAVAILABLE',
      coverageComplete: false,
    });
    expect(missing).toMatchObject({
      status: 'ANCHOR_NOT_FOUND',
      coverageComplete: false,
      graphSnapshotId: 'current-graph',
    });
  });
});
