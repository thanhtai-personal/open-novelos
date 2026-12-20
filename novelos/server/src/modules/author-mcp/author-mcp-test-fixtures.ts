// Shared fixtures for Author MCP response-size and compaction specs.

// A graph node shaped like a real outline node with recorded skill provenance.
export function graphNodeFixture(index: number) {
  return {
    id: `outline:doc-1:l3-${index}`,
    resourceType: 'STORY_GRAPH_NODE',
    kind: 'outline',
    subtype: 'sequence',
    label: `L3 sequence ${index}`,
    status: 'CURRENT',
    stableId: `l3-${index}`,
    documentId: 'doc-1',
    versionId: 'ver-1',
    resolutionLevel: 3,
    parentStableId: `l2-${Math.floor(index / 4)}`,
    nextNodeId: `outline:doc-1:l3-${index + 1}`,
    contentVersionId: null,
    skillProvenance: Array.from({ length: 24 }, (_, row) => ({
      stableId: `l3-${index}`,
      skillId: `00000000-0000-4000-8000-${String(row).padStart(12, '0')}`,
      version: 3,
      usageStage: 'GENERATION',
      status: 'LOADED',
      sourceRef: `skills/novelos-outline-craft-${row}/SKILL.md`,
      appliedReported: true,
    })),
    provenance: { ownerId: 'doc-1', sourcePath: 'outline/arc-1.md' },
  };
}
