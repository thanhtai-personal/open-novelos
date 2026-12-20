import {
  canUseGraphqlRead,
  graphqlReadEnabled,
} from '@server/root/modules/story-query-graphql/story-query-graphql.config';

describe('GraphQL canary flag', () => {
  it('is disabled by default and by any non-true value', () => {
    expect(graphqlReadEnabled({})).toBe(false);
    expect(graphqlReadEnabled({ MCP_GRAPHQL_READ_ENABLED: 'false' })).toBe(
      false,
    );
    expect(graphqlReadEnabled({ MCP_GRAPHQL_READ_ENABLED: '1' })).toBe(false);
    expect(graphqlReadEnabled({ MCP_GRAPHQL_READ_ENABLED: 'TRUE' })).toBe(
      false,
    );
  });

  it('allows only active admins after an explicit flag', () => {
    const enabled = { MCP_GRAPHQL_READ_ENABLED: 'true' };
    expect(canUseGraphqlRead(null, enabled)).toBe(false);
    expect(
      canUseGraphqlRead({ role: 'editor', status: 'active' }, enabled),
    ).toBe(false);
    expect(
      canUseGraphqlRead({ role: 'admin', status: 'locked' }, enabled),
    ).toBe(false);
    expect(
      canUseGraphqlRead({ role: 'admin', status: 'disabled' }, enabled),
    ).toBe(false);
    expect(
      canUseGraphqlRead({ role: 'admin', status: 'active' }, enabled),
    ).toBe(true);
    expect(canUseGraphqlRead({ role: 'admin', status: 'active' }, {})).toBe(
      false,
    );
  });
});
