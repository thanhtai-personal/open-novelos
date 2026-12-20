import { Script } from 'node:vm';
import {
  AUTHOR_HUB_ACTION_GROUPS,
  AUTHOR_HUB_ACTION_PERMISSIONS,
  AUTHOR_HUB_ACTIONS,
  AUTHOR_HUB_REVOKE_PROMPTS,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';
import { buildAuthorHubRuntime } from '@server/root/modules/author-mcp/author-mcp-author-hub-runtime';
import { AUTHOR_HUB_HTML } from '@server/root/modules/author-mcp/author-mcp-author-hub-ui';

describe('Author Hub rule waiver and revoke controls', () => {
  it('offers the session rule waiver next to the other permissions', () => {
    const permissions = AUTHOR_HUB_ACTION_GROUPS.find(
      (group) => group.id === 'permissions',
    );
    expect(permissions?.actionIds).toEqual([
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
    ]);
    const waiver = AUTHOR_HUB_ACTIONS.find(
      (action) => action.id === 'grant-rule-waiver',
    );
    expect(waiver?.prompt).toContain('`workflow.rule_waiver`');
    expect(waiver?.prompt).toContain('grant_author_action_permission');
    expect(AUTHOR_HUB_ACTION_PERMISSIONS['grant-rule-waiver']).toBe(
      'workflow.rule_waiver',
    );
  });

  it('renders a revoke button for every permission', () => {
    for (const id of Object.keys(AUTHOR_HUB_ACTION_PERMISSIONS)) {
      expect(AUTHOR_HUB_HTML).toContain(`data-author-revoke="${id}"`);
      expect(AUTHOR_HUB_HTML).toContain(`data-author-permission="${id}"`);
    }
    expect(AUTHOR_HUB_REVOKE_PROMPTS['grant-approve']).toContain(
      'revokeApprovalPermission',
    );
    expect(AUTHOR_HUB_REVOKE_PROMPTS['grant-rule-waiver']).toContain(
      'revokeAuthorActionPermission',
    );
    expect(AUTHOR_HUB_REVOKE_PROMPTS['grant-rule-waiver']).toContain(
      '`workflow.rule_waiver`',
    );
  });

  it('emits runtime JavaScript that parses', () => {
    expect(() => new Script(buildAuthorHubRuntime())).not.toThrow();
  });
});
