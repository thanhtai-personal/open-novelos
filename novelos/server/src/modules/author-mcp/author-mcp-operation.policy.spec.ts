import {
  AUTHOR_MCP_OPERATIONS,
  AUTHOR_MCP_PERMISSIONS,
} from '@server/root/modules/author-mcp/author-mcp-operation.policy';

describe('author MCP operation policy', () => {
  it('exports the consolidated contract with session-scoped review permission', () => {
    expect(AUTHOR_MCP_OPERATIONS).toHaveLength(52);
    expect(AUTHOR_MCP_OPERATIONS).toContain('importStoryChapters');
    expect(AUTHOR_MCP_OPERATIONS).toContain('githubSync');
    expect(AUTHOR_MCP_OPERATIONS).toContain('searchStoryGraph');
    expect(AUTHOR_MCP_OPERATIONS).not.toContain('rebuildStoryGraph');
    expect(AUTHOR_MCP_OPERATIONS).toContain('completeStoryGraphLinks');
    expect(AUTHOR_MCP_OPERATIONS).toContain('reconcileStoryGraph');
    expect(AUTHOR_MCP_OPERATIONS).toContain('getOutlineRefinementChildren');
    expect(AUTHOR_MCP_OPERATIONS).toContain('prepareOutlineContext');
    expect(AUTHOR_MCP_OPERATIONS).toContain('createMotifProposal');
    expect(AUTHOR_MCP_OPERATIONS).toContain('createProjectMotif');
    expect(AUTHOR_MCP_OPERATIONS).toContain('validateOutlineCandidate');
    expect(AUTHOR_MCP_OPERATIONS).toContain('workflowPermission');
    expect(AUTHOR_MCP_OPERATIONS).toContain('createProjectSceneSample');
    expect(AUTHOR_MCP_OPERATIONS).toContain('assignChapterNumber');
    expect(AUTHOR_MCP_OPERATIONS).toContain('listProjectStyles');
    expect(AUTHOR_MCP_OPERATIONS).toContain('getProjectStyle');
    expect(AUTHOR_MCP_OPERATIONS).toContain('selectProjectStyle');
    expect(AUTHOR_MCP_OPERATIONS).toContain('proposeProjectStyleUpdate');
    expect(AUTHOR_MCP_PERMISSIONS).toEqual([
      'review.approve',
      'review.reject',
      'story.soft_delete',
      'story.graph.reconcile',
      'workflow.rule_waiver',
    ]);
  });
});
