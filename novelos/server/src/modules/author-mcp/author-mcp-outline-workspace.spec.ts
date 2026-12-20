import { Script } from 'node:vm';
import {
  OUTLINE_WORKSPACE_HTML,
  OUTLINE_WORKSPACE_RESOURCE_URI,
  buildOutlineWorkspaceData,
  deriveOutlineNextAction,
  deriveOutlinePresentation,
} from '@server/root/modules/author-mcp/author-mcp-outline-workspace';

describe('NovelOS outline workspace', () => {
  it('publishes an isolated fullscreen two-region list/focus app', () => {
    expect(OUTLINE_WORKSPACE_RESOURCE_URI).toBe(
      'ui://novelos/outline-workspace-v3.html',
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain('workspace-layout-fullscreen');
    expect(OUTLINE_WORKSPACE_HTML).toContain('get_outline_workspace_data');
    expect(OUTLINE_WORKSPACE_HTML).toContain('start_author_activity');
    expect(OUTLINE_WORKSPACE_HTML).toContain('createOutlineProposal');
    expect(OUTLINE_WORKSPACE_HTML).toContain('validateOutlineCandidate');
    expect(OUTLINE_WORKSPACE_HTML).toContain('show_review_workspace');
    expect(OUTLINE_WORKSPACE_HTML).toContain('data-compact-view="list"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('data-compact-region="list"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('data-compact-region="focus"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('id="outline-back"');
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "ws.setCompactView(content, 'focus')",
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "ws.setCompactView(content, 'list')",
    );
    expect(OUTLINE_WORKSPACE_HTML).not.toContain('workspace-pane-center');
    expect(OUTLINE_WORKSPACE_HTML).not.toContain(
      'class="workspace-pane workspace-pane-right"',
    );
    expect(OUTLINE_WORKSPACE_HTML).not.toContain('id="outline-validate"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('class="workspace-utility"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('Thông tin kỹ thuật');
    expect(OUTLINE_WORKSPACE_HTML).not.toContain("addFact(facts, 'Stable ID'");
    expect(OUTLINE_WORKSPACE_HTML).toContain('facts.slice(0, 4)');
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      'record(record(data).presentation)',
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "actionId === 'open_activity' || actionId === 'retry_activity'",
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "['create_outline', 'refine_outline', 'validate_outline'].includes(actionId)",
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "if (filter === 'pending') button.hidden",
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain('id="outline-search"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('id="outline-history"');
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      'grid-template-columns:minmax(220px,34%) minmax(0,66%)',
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      '.workspace-layout-fullscreen { min-height:0; }',
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain(
      "action.id === 'resolve_outline_authority'",
    );
    expect(OUTLINE_WORKSPACE_HTML).toContain('data-outline-filter="current"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('data-outline-filter="rejected"');
    expect(OUTLINE_WORKSPACE_HTML).toContain('Bị từ chối');
    expect(OUTLINE_WORKSPACE_HTML).toContain('data:image/png;base64,');
    expect(OUTLINE_WORKSPACE_HTML).not.toContain('/icons/novelos-mark.png');
    const script = OUTLINE_WORKSPACE_HTML.match(
      /<script>([\s\S]*)<\/script>/,
    )?.[1];
    expect(() => new Script(script!)).not.toThrow();
  });

  it.each([
    [{ outline: null }, 'create_outline'],
    [
      {
        outline: null,
        projectedPendingCount: 1,
      },
      'open_review',
    ],
    [
      {
        outline: null,
        projectedOutlineCount: 3,
      },
      'resolve_outline_authority',
    ],
    [
      {
        outline: { id: 'outline-1', status: 'WORKING' },
        sufficiency: { readyForChapterMap: false },
      },
      'refine_outline',
    ],
    [
      {
        outline: { id: 'outline-1', status: 'WORKING' },
        sufficiency: { readyForChapterMap: true },
      },
      'validate_outline',
    ],
    [
      {
        outline: { id: 'outline-1', status: 'PENDING_REVIEW' },
        sufficiency: { readyForChapterMap: true },
      },
      'open_review',
    ],
  ])('derives the next outline step', (input, expected) => {
    expect(deriveOutlineNextAction(input).id).toBe(expected);
  });

  it('uses the active Story Graph tree when the workflow owner is absent', () => {
    const data = buildOutlineWorkspaceData({
      outline: null,
      graph: {
        snapshot: { id: 'snapshot-1', source_knowledge_version: 'kv_12' },
        nodes: [
          {
            node_id: 'outline-node-1',
            kind: 'outline',
            subtype: 'EVENT_SEQUENCE',
            label: 'Dấu hiệu trước lệnh',
            status: 'APPROVED',
            provenance_json: { outlineUnitStableId: 'l3-3' },
            data_json: { stableId: 'l3-3', resolutionLevel: 3, order: 3 },
          },
        ],
      },
      activities: [],
    });

    expect(data.units).toHaveLength(1);
    expect(data.selectedNode).toMatchObject({
      stableId: 'l3-3',
      title: 'Dấu hiệu trước lệnh',
    });
    expect(data.projection).toMatchObject({
      source: 'ACTIVE_STORY_GRAPH',
      counts: { current: 1 },
    });
    expect(data.nextAction).toMatchObject({
      id: 'resolve_outline_authority',
      disabled: true,
    });
  });

  it('keeps a missing selection explicit instead of selecting the wrong node', () => {
    const data = buildOutlineWorkspaceData({
      outline: {
        id: 'outline-1',
        outlineUnits: [{ stableId: 'root', title: 'Root' }],
      },
      children: { children: [] },
      validation: null,
      activities: [],
      selectedStableId: 'removed-node',
    });
    expect(data.selectedNode).toBeNull();
    expect(data.selectionMissing).toBe(true);
  });

  describe('deriveOutlinePresentation', () => {
    const currentNode = {
      stableId: 'current-node',
      title: 'Current node',
      statusGroup: 'current',
    };
    const base = {
      outline: { id: 'outline-1', status: 'WORKING' },
      units: [currentNode],
      selectedNode: currentNode,
      selectionMissing: false,
      selectionRequested: false,
      sufficiency: { readyForChapterMap: false },
      projection: { counts: { current: 1, pending: 0 } },
      activities: [],
    };

    it.each([
      ['O1 overview', base, 'overview', 'refine_outline', true],
      [
        'O2 exact current',
        {
          ...base,
          selectionRequested: true,
          sufficiency: { readyForChapterMap: true },
        },
        'current',
        'validate_outline',
        true,
      ],
      [
        'O3 empty',
        {
          ...base,
          outline: null,
          units: [],
          selectedNode: null,
          projection: { counts: { current: 0, pending: 0 } },
        },
        'empty',
        'create_outline',
        false,
      ],
      [
        'O4 pending',
        {
          ...base,
          selectedNode: { stableId: 'pending', statusGroup: 'pending' },
        },
        'pending',
        'open_review',
        false,
      ],
      [
        'O5 historical',
        {
          ...base,
          selectedNode: { stableId: 'old', statusGroup: 'superseded' },
        },
        'historical',
        'select_current',
        false,
      ],
      [
        'O6 owner unresolved',
        {
          ...base,
          outline: null,
          projection: { counts: { current: 3, pending: 0 } },
        },
        'owner-unresolved',
        'resolve_outline_authority',
        false,
      ],
      [
        'O7 active activity',
        {
          ...base,
          activities: [
            {
              id: 'activity-1',
              status: 'INTERRUPTED',
              title: 'Refine outline',
              targetId: 'current-node',
            },
          ],
        },
        'activity',
        'retry_activity',
        false,
      ],
    ])(
      '%s maps to a safe author-facing state',
      (_name, input, mode, actionId, canValidate) => {
        const result = deriveOutlinePresentation(input);
        expect(result).toMatchObject({ mode, canValidate });
        expect(result.primaryAction?.id ?? null).toBe(actionId);
      },
    );

    it.each(['pending', 'rejected', 'superseded'])(
      'never exposes proposal creation for %s nodes',
      (statusGroup) => {
        const result = deriveOutlinePresentation({
          ...base,
          selectedNode: { stableId: statusGroup, statusGroup },
        });
        expect(result.primaryAction?.id).not.toBe('refine_outline');
        expect(result.primaryAction?.id).not.toBe('create_outline');
        expect(result.canValidate).toBe(false);
      },
    );

    it('keeps a missing exact selection empty and read-only', () => {
      const result = deriveOutlinePresentation({
        ...base,
        selectedNode: currentNode,
        selectionMissing: true,
        selectionRequested: true,
      });
      expect(result).toMatchObject({
        mode: 'selection-missing',
        selectedNode: null,
        canValidate: false,
        primaryAction: { id: 'select_current' },
      });
      expect(result.readOnlyReason).toBeTruthy();
    });
  });
});
