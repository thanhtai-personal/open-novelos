import {
  AI_USE_POLICY_REF,
  compactAuthorMcpResult,
  compactContinuationPage,
} from '@server/root/modules/author-mcp/author-mcp-response-compaction';
import { NOVELOS_AI_USE_POLICY } from '@server/root/modules/story-workflow/ai-protected-internals.policy';
import { graphNodeFixture } from '@server/root/modules/author-mcp/author-mcp-test-fixtures';

describe('Author MCP response compaction', () => {
  it('replaces aiUsePolicy with policyRef outside prepare tools', () => {
    const read = compactAuthorMcpResult(
      { value: 1, aiUsePolicy: NOVELOS_AI_USE_POLICY },
      { toolName: 'getStoryProgress', readOnly: true },
    );
    expect(read).toEqual({ value: 1, policyRef: AI_USE_POLICY_REF });

    const prepare = compactAuthorMcpResult(
      { aiUsePolicy: NOVELOS_AI_USE_POLICY },
      { toolName: 'prepareOutlineContext', readOnly: true },
    );
    expect(prepare).toEqual({ aiUsePolicy: NOVELOS_AI_USE_POLICY });
  });

  it('drops empty routing and duplicate orchestration only on reads', () => {
    const routing = [{ skillId: 's', version: 1 }];
    expect(
      compactAuthorMcpResult(
        {
          skillRouting: routing,
          skillRoutingWarnings: [],
          skillOrchestration: { routedSkills: routing },
        },
        { toolName: 'getActiveOutline', readOnly: true },
      ),
    ).toEqual({ skillRouting: routing });
    expect(
      compactAuthorMcpResult(
        { skillRouting: [], skillOrchestration: {} },
        { toolName: 'createChapterDraft', readOnly: false },
      ),
    ).toEqual({ skillRouting: [], skillOrchestration: {} });
  });

  it('keeps read budget metadata only when it carries information', () => {
    expect(
      compactAuthorMcpResult(
        {
          continuationHint: null,
          requestedMaxChars: 5000,
          appliedMaxChars: 5000,
          responseBudget: { partial: false },
        },
        { toolName: 'getStoryDocument', readOnly: true },
      ),
    ).toEqual({});
    const shrunk = {
      continuationHint: 'Continue with contentOffset=3500',
      requestedMaxChars: 5000,
      appliedMaxChars: 3500,
      responseBudget: { partial: true },
    };
    expect(
      compactAuthorMcpResult(shrunk, {
        toolName: 'getStoryDocument',
        readOnly: true,
      }),
    ).toEqual(shrunk);
  });

  it('returns compact graph nodes unless detail fields are requested', () => {
    const page = { items: [graphNodeFixture(1)], pagination: { total: 1 } };
    const compact = compactAuthorMcpResult(page, {
      toolName: 'searchStoryGraph',
      readOnly: true,
      payload: {},
    }) as { items: Record<string, unknown>[] };
    expect(compact.items[0]).toEqual({
      id: 'outline:doc-1:l3-1',
      kind: 'outline',
      subtype: 'sequence',
      label: 'L3 sequence 1',
      status: 'CURRENT',
      stableId: 'l3-1',
      documentId: 'doc-1',
      versionId: 'ver-1',
      resolutionLevel: 3,
      parentStableId: 'l2-0',
      nextNodeId: 'outline:doc-1:l3-2',
      skillProvenanceCount: 24,
    });

    const withProvenance = compactAuthorMcpResult(page, {
      toolName: 'searchStoryGraph',
      readOnly: true,
      payload: { fields: ['skillProvenance'] },
    }) as { items: Record<string, unknown>[] };
    expect(withProvenance.items[0].skillProvenance).toHaveLength(24);
    expect(withProvenance.items[0].provenance).toBeUndefined();

    const verbose = compactAuthorMcpResult(page, {
      toolName: 'searchStoryGraph',
      readOnly: true,
      payload: { verbose: true },
    }) as { items: Record<string, unknown>[] };
    expect(verbose.items[0].provenance).toEqual(page.items[0].provenance);
  });

  it('keeps version identity and offsets on continuation pages', () => {
    expect(
      compactContinuationPage({
        id: 'doc-1',
        slug: 'chuong-1',
        title: 'Chương 1',
        status: 'APPROVED',
        baseVersionId: 'ver-1',
        baseOwnerRevision: 4,
        contentMd: 'phần tiếp',
        contentOffset: 24000,
        contentTotalChars: 30000,
        nextContentOffset: null,
        truncated: false,
        readReceipt: { recorded: true },
        policyRef: AI_USE_POLICY_REF,
      }),
    ).toEqual({
      id: 'doc-1',
      baseVersionId: 'ver-1',
      baseOwnerRevision: 4,
      contentMd: 'phần tiếp',
      contentOffset: 24000,
      contentTotalChars: 30000,
      nextContentOffset: null,
      truncated: false,
      policyRef: AI_USE_POLICY_REF,
      continuationPage: true,
    });
  });
});
