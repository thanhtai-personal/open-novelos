import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';

/** Feature remains off until the dedicated GraphQL read tool passes canary tests. */
export function graphqlReadEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.MCP_GRAPHQL_READ_ENABLED === 'true';
}

/** Trusted server-side user role, not user-editable JWT/user_metadata. */
export function canUseGraphqlRead(
  user: Pick<AuthUser, 'role' | 'status'> | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    graphqlReadEnabled(env) &&
    user?.role === 'admin' &&
    user.status === 'active'
  );
}
