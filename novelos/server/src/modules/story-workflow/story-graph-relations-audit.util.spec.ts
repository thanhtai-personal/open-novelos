import {
  auditStoryGraphRelations,
  type GraphRelationAuditManifest,
} from '@server/root/modules/story-workflow/story-graph-relations-audit.util';
import type { ActiveStoryGraph } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { auditOutlineGraphReferences } from '@server/root/modules/story-workflow/story-graph-integrity-audit.util';

const node = (
  id: string,
  kind = 'outline',
  documentId = 'l2',
  versionId = 'l2-v1',
  status = 'APPROVED',
) => ({
  node_id: id,
  kind,
  subtype: kind,
  label: id,
  status,
  provenance_json: { documentId, versionId },
  data_json: {},
});
const edge = (from: string, to: string, kind: string, scope = 'outline') => ({
  edge_id: from + ':' + kind + ':' + to,
  kind,
  from_node_id: from,
  to_node_id: to,
  scope,
  role: null,
  data_json: {},
});
const graph = (
  nodes: ReturnType<typeof node>[],
  edges: ReturnType<typeof edge>[],
  knowledgeVersion = 'kv_8',
): ActiveStoryGraph => ({
  snapshot: {
    id: 'active-snapshot',
    source_knowledge_version: knowledgeVersion,
  },
  nodes,
  edges,
});
const l1 = {
  documentId: 'l1',
  versionId: 'l1-v1',
  resolutionLevel: 1,
  status: 'APPROVED',
  units: [
    { stableId: 'a', order: 1 },
    { stableId: 'b', order: 2 },
  ],
};
const l2 = {
  documentId: 'l2',
  versionId: 'l2-v1',
  resolutionLevel: 2,
  status: 'APPROVED',
  units: [
    {
      stableId: 'a1',
      order: 1,
      refinesFrom: [
        { outlineId: 'l1', stableId: 'a', sourceVersionId: 'l1-v1' },
      ],
    },
    {
      stableId: 'a2',
      order: 2,
      continuityOut: 'Exit state persists',
      refinesFrom: [
        { outlineId: 'l1', stableId: 'a', sourceVersionId: 'l1-v1' },
      ],
    },
    {
      stableId: 'b1',
      order: 3,
      continuityIn: 'Entry reflects prior exit',
      refinesFrom: [
        { outlineId: 'l1', stableId: 'b', sourceVersionId: 'l1-v1' },
      ],
    },
  ],
};
const l1a = 'outline:l1:a',
  l1b = 'outline:l1:b';
const l2a1 = 'outline:l2:a1',
  l2a2 = 'outline:l2:a2',
  l2b1 = 'outline:l2:b1';
const baseNodes = [
  node(l1a, 'outline', 'l1', 'l1-v1'),
  node(l1b, 'outline', 'l1', 'l1-v1'),
  node(l2a1),
  node(l2a2),
  node(l2b1),
];
const baseEdges = [
  edge(l1a, l1b, 'sequence_next'),
  edge(l2a1, l2a2, 'sequence_next'),
  edge(l2a2, l2b1, 'sequence_next'),
  edge(l2a1, l1a, 'outline_refines_parent'),
  edge(l2a2, l1a, 'outline_refines_parent'),
  edge(l2b1, l1b, 'outline_refines_parent'),
];
const inventory = (extra: Partial<GraphRelationAuditManifest> = {}) => ({
  sourceKnowledgeVersion: 'kv_8',
  outlines: [l1, l2],
  ...extra,
});

describe('source-to-ACTIVE-Graph relation reconciliation', () => {
  it('accepts matching numeric snapshot and kv-prefixed source without skipping edge checks', () => {
    const projected = auditStoryGraphRelations(
      graph(baseNodes, baseEdges, '8'),
      inventory(),
    );
    expect(projected.status).toBe('PARTIAL');
    expect(projected.issuesByRelation.outline_refines_parent).toMatchObject({
      expected: 3,
      projected: 3,
      issues: 0,
    });

    const canonId = 'owner:document:canon-1';
    const outlineReference = auditOutlineGraphReferences({
      graph: graph(
        [...baseNodes, node(canonId, 'canon')],
        [...baseEdges, edge(l2a1, canonId, 'outline_links_canon')],
        '8',
      ),
      documentId: 'l2',
      versionId: 'l2-v1',
      sourceKnowledgeVersion: 'kv_8',
      units: [
        {
          stableId: 'a1',
          references: [{ type: 'CANON', ownerId: 'canon-1' }],
        },
      ],
    });
    expect(outlineReference.projectedCount).toBe(1);
    expect(outlineReference.integrity.status).toBe('PARTIAL');

    expect(
      auditStoryGraphRelations(graph(baseNodes, baseEdges, '7'), inventory())
        .status,
    ).toBe('PARTIAL');
    expect(
      auditOutlineGraphReferences({
        graph: graph(baseNodes, baseEdges, '7'),
        documentId: 'l2',
        versionId: 'l2-v1',
        sourceKnowledgeVersion: 'kv_8',
        units: [],
      }).integrity.status,
    ).toBe('PARTIAL');
  });

  it('does not PASS when the graph is down or stale', () => {
    expect(auditStoryGraphRelations(null, inventory()).status).toBe(
      'GRAPH_UNAVAILABLE',
    );
    const stale = auditStoryGraphRelations(
      graph(baseNodes, baseEdges, 'kv_7'),
      inventory(),
    );
    expect(stale.status).toBe('PARTIAL');
    expect(stale.totalProjected).toBeGreaterThan(0);
    expect(stale.issues).toContainEqual(
      expect.objectContaining({ code: 'GRAPH_STALE' }),
    );
    expect(stale.complete).toBe(false);
  });

  it('counts confirmed canon links on a graph with an older knowledge counter', () => {
    const canonId = 'owner:document:canon-1';
    const checked = auditOutlineGraphReferences({
      graph: graph(
        [...baseNodes, node(canonId, 'canon')],
        [...baseEdges, edge(l2a1, canonId, 'outline_links_canon')],
        'kv_7',
      ),
      documentId: 'l2',
      versionId: 'l2-v1',
      sourceKnowledgeVersion: 'kv_8',
      units: [
        { stableId: 'a1', references: [{ type: 'CANON', ownerId: 'canon-1' }] },
      ],
    });
    expect(checked.projectedCount).toBe(1);
    expect(checked.integrity.status).toBe('PARTIAL');
    expect(checked.integrity.issues).toContainEqual(
      expect.objectContaining({ code: 'GRAPH_STALE' }),
    );
  });

  it('resolves L2 parent links by node identity without mistaking outline_parent for refinement', () => {
    const good = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory(),
    );
    expect(good.issues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'BROKEN_REFINEMENT' }),
      ]),
    );
    expect(good.status).toBe('PARTIAL'); // other source domains not loaded
    expect(good.issuesByRelation.outline_refines_parent).toMatchObject({
      expected: 3,
      projected: 3,
      issues: 0,
    });
    // A stored version that differs from the parent's current version is
    // audit-only: the link still resolves by node identity.
    const staleVersionParent = {
      ...l2,
      units: l2.units.map((unit) => ({
        ...unit,
        refinesFrom: [
          { outlineId: 'l1', stableId: 'a', sourceVersionId: 'l1-v0' },
        ],
      })),
    };
    const staleVersion = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({ outlines: [l1, staleVersionParent] }),
    );
    expect(staleVersion.issues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'BROKEN_REFINEMENT' }),
      ]),
    );
    // A parent at the wrong resolution level is still a broken refinement.
    const wrongLevelParent = {
      ...l2,
      units: l2.units.map((unit) => ({
        ...unit,
        refinesFrom: [
          { outlineId: 'l1', stableId: 'a', sourceVersionId: 'l1-v1' },
        ],
      })),
    };
    const invalid = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({
        outlines: [{ ...l1, resolutionLevel: 2 }, wrongLevelParent],
      }),
    );
    expect(invalid.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'BROKEN_REFINEMENT' }),
      ]),
    );
    expect(invalid.status).toBe('ISSUES');
  });

  it('detects a missing L2 -> L1 edge and refuses source-unverified parent', () => {
    const missing = auditStoryGraphRelations(
      graph(
        baseNodes,
        baseEdges.filter(
          (e) =>
            !(e.from_node_id === l2a2 && e.kind === 'outline_refines_parent'),
        ),
      ),
      inventory(),
    );
    expect(missing.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'MISSING_PROJECTED_EDGE',
          relation: 'outline_refines_parent',
          from: l2a2,
        }),
      ]),
    );
    const unresolved = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({ outlines: [l2] }),
    );
    expect(unresolved.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'SOURCE_UNVERIFIED',
          relation: 'outline_refines_parent',
        }),
      ]),
    );
  });

  it('detects a sequence cycle, double successor, and skipped sibling', () => {
    const invalid = auditStoryGraphRelations(
      graph(baseNodes, [
        ...baseEdges,
        edge(l2b1, l2a1, 'sequence_next'),
        edge(l2a1, l2b1, 'sequence_next'),
      ]),
      inventory(),
    );
    expect(
      invalid.issues.filter((issue) => issue.code === 'BROKEN_SEQUENCE').length,
    ).toBeGreaterThan(1);
    const skipped = auditStoryGraphRelations(
      graph(
        baseNodes,
        baseEdges
          .filter((e) => !(e.from_node_id === l2a1 && e.to_node_id === l2a2))
          .concat([edge(l2a1, l2b1, 'sequence_next')]),
      ),
      inventory(),
    );
    expect(skipped.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'BROKEN_SEQUENCE', from: l2a1 }),
      ]),
    );
  });

  it('detects missing automatic handoff between adjacent L2 children of different parents', () => {
    const withoutHandoff = {
      ...l2,
      units: l2.units.map((unit) => {
        if (unit.stableId === 'a2') return { ...unit, continuityOut: '' };
        if (unit.stableId === 'b1') return { ...unit, continuityIn: '' };
        return unit;
      }),
    };
    const checked = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({ outlines: [l1, withoutHandoff] }),
    );
    expect(checked.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'CROSS_BOUNDARY_HANDOFF_MISSING',
          from: l2a2,
          to: l2b1,
        }),
      ]),
    );
  });

  it('allows same-document L2 A3 -> B1 continuation with evidence', () => {
    const valid = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({
        handoffs: [
          {
            from: l2a2,
            to: l2b1,
            exitEvidence: 'A2 consequence carried forward',
            entryEvidence: 'B1 retains same state',
          },
        ],
      }),
    );
    expect(valid.issues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'CROSS_BOUNDARY_HANDOFF_MISSING' }),
      ]),
    );
    const invalid = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({ handoffs: [{ from: l2a2, to: l2b1 }] }),
    );
    expect(invalid.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'CROSS_BOUNDARY_HANDOFF_MISSING' }),
      ]),
    );
  });

  it('does not invent cross-document next; detects the unsupported bridge', () => {
    const external = 'outline:other-doc:first';
    const invalid = auditStoryGraphRelations(
      graph(
        [...baseNodes, node(external, 'outline', 'other-doc', 'other-v')],
        [...baseEdges, edge(l2b1, external, 'sequence_next')],
      ),
      inventory({
        handoffs: [
          {
            from: l2b1,
            to: external,
            exitEvidence: 'ending',
            entryEvidence: 'arrival',
          },
        ],
      }),
    );
    expect(invalid.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'BROKEN_SEQUENCE',
          from: l2b1,
          to: external,
        }),
      ]),
    );
  });

  it('does not treat an unverified canon reference as projected', () => {
    const source = {
      ...l1,
      units: [
        {
          ...l1.units[0],
          references: [
            {
              type: 'CANON',
              ownerId: 'canon-1',
              resolutionState: 'UNVERIFIED',
            },
          ],
        },
        l1.units[1],
      ],
    };
    const checked = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({ outlines: [source, l2] }),
    );
    expect(checked.issuesByRelation.outline_links_canon).toMatchObject({
      expected: 1,
      projected: 0,
      issues: 1,
    });
    expect(checked.status).toBe('SOURCE_UNRESOLVED');
  });

  it('rejects a missing canon edge and stale outline source versions', () => {
    const source = {
      ...l1,
      units: [
        {
          stableId: 'a',
          order: 1,
          references: [{ type: 'CANON', ownerId: 'canon-1' }],
        },
      ],
    };
    const g = graph(
      [...baseNodes, node('owner:document:canon-1', 'canon')],
      baseEdges,
    );
    const missing = auditStoryGraphRelations(
      g,
      inventory({ outlines: [source, l2] }),
    );
    expect(missing.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'MISSING_PROJECTED_EDGE',
          relation: 'outline_links_canon',
        }),
      ]),
    );
    const mismatched = graph(
      [node(l1a, 'outline', 'l1', 'old-l1-version'), ...baseNodes.slice(1)],
      baseEdges,
    );
    expect(auditStoryGraphRelations(mismatched, inventory()).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'OWNER_OR_VERSION_MISMATCH',
          from: l1a,
        }),
      ]),
    );
  });

  it('detects a switched manuscript prose version on a stable Chapter Point', () => {
    const chapter = {
      chapterNumber: 1,
      documentId: 'manuscript-1',
      proseVersionId: 'edit-v2',
      branch: 'EDIT' as const,
      outlineNodeIds: [l2a1],
    };
    const chapterNode = {
      ...node('CHAPTER-0001', 'chapter', 'chapter-map', 'map-v1'),
      data_json: {
        manuscriptDocumentId: 'manuscript-1',
        proseVersionId: 'raw-v1',
      },
    };
    const g = graph(
      [...baseNodes, chapterNode],
      [
        ...baseEdges,
        edge('CHAPTER-0001', l2a1, 'chapter_candidate_outline', 'chapter'),
      ],
    );
    const audit = auditStoryGraphRelations(
      g,
      inventory({ chapters: [chapter] }),
    );
    expect(audit.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'PROJECTION_STALE',
          relation: 'chapter_point',
        }),
      ]),
    );
    expect(audit.issuesByRelation.chapter_candidate_outline.projected).toBe(1);
  });

  it('does not settle foreshadow payoff without prose evidence', () => {
    const thread = node('THREAD-1', 'foreshadow', 'thread-owner', 'thread-v1');
    const payoff = auditStoryGraphRelations(
      graph([...baseNodes, thread], baseEdges),
      inventory({
        foreshadows: [
          {
            threadNodeId: 'THREAD-1',
            state: 'PAID_OFF',
            placementChapterNodeIds: [],
            payoffChapterNodeIds: ['CHAPTER-0002'],
          },
        ],
      }),
    );
    expect(payoff.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'FORESHADOW_STATE_MISMATCH' }),
      ]),
    );
  });

  it('marks Character Projection stale when prose hash changes or RAW is SETTLED', () => {
    const audit = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({
        projections: [
          {
            chapterNumber: 1,
            chapterVersionId: 'raw-v1',
            characterId: 'hero',
            sourceProseHash: 'hash-old',
            expectedProseHash: 'hash-current',
            status: 'SETTLED',
            branch: 'RAW',
            evidence: 'line in the prose',
          },
        ],
      }),
    );
    expect(audit.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'PROJECTION_STALE',
          relation: 'character_projection',
        }),
        expect.objectContaining({
          code: 'UNSUPPORTED_RELATION',
          relation: 'character_projection_graph',
        }),
      ]),
    );
  });

  it('disallows a planned World Timeline checkpoint as settled truth', () => {
    const audit = auditStoryGraphRelations(
      graph(baseNodes, baseEdges),
      inventory({
        checkpoints: [
          {
            chapterNumber: 20,
            branch: 'PLANNED',
            status: 'SETTLED',
            proseVersionId: 'outline-only',
          },
        ],
      }),
    );
    expect(audit.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'WORLD_TIMELINE_SOURCE_MISMATCH' }),
      ]),
    );
  });

  it('refuses cross-project private source edges even when the edge is present', () => {
    const crossCanon = {
      ...node('owner:document:canon-foreign', 'canon'),
      provenance_json: {
        ...node('owner:document:canon-foreign', 'canon').provenance_json,
        projectId: 'another-project',
      },
      data_json: { projectId: 'another-project', resourceScope: 'PROJECT' },
    };
    const source = {
      ...l1,
      units: [
        {
          ...l1.units[0],
          references: [
            {
              type: 'CANON',
              ownerId: 'canon-foreign',
            },
          ],
        },
        l1.units[1],
      ],
    };
    const result = auditStoryGraphRelations(
      graph(
        [...baseNodes, crossCanon],
        [...baseEdges, edge(l1a, crossCanon.node_id, 'outline_links_canon')],
      ),
      inventory({ projectId: 'project-1', outlines: [source, l2] }),
    );
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'CROSS_PROJECT_EDGE',
          relation: 'outline_links_canon',
        }),
      ]),
    );
    expect(result.status).toBe('ISSUES');
  });

  it('rejects a parent link that crosses owners and an extra stale refinement', () => {
    const audit = auditStoryGraphRelations(
      graph(baseNodes, [
        ...baseEdges,
        edge(l2a1, l1a, 'outline_parent'),
        edge(l2b1, l1a, 'outline_refines_parent'),
      ]),
      inventory(),
    );
    expect(audit.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'BROKEN_PARENT' }),
        expect.objectContaining({ code: 'EXTRA_OR_STALE_EDGE' }),
      ]),
    );
  });
});
