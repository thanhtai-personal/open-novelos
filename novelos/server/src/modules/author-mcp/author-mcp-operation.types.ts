import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';
import type { AuthorAutomationPrincipal } from '@server/root/modules/story-workflow/author-automation-principal';

export type DtoConstructor<T extends object> = new () => T;
export type OperationInput = {
  operation: AuthorMcpOperation;
  projectId: string;
  pathParams?: Record<string, string>;
  query?: Record<string, string | number | boolean>;
  payload?: Record<string, unknown>;
  idempotencyKey?: string;
  session?: { oauthClientId: string; chatSessionId: string };
  /** Set only by a dedicated confirmation-gated MCP tool. Generic operations cannot mint review grants. */
  approvalGrantConfirmed?: boolean;
};

export type OperationValidator = <T extends object>(
  type: DtoConstructor<T>,
  value: Record<string, unknown>,
  source?: 'payload' | 'query',
) => Promise<T>;

export type AuthorMcpHandlerContext = {
  user: AuthUser;
  input: OperationInput;
  projectId: string;
  payload: Record<string, unknown>;
  query: Record<string, string | number | boolean>;
  principal: AuthorAutomationPrincipal;
  validateOperation: OperationValidator;
  /** Rejects waivable rule violations unless the author waived rules for the session. */
  ruleGate?: (
    warnings: unknown[],
  ) => Promise<{ waivedRules: Array<Record<string, unknown>> } | null>;
};

export type AuthorMcpHandler = (
  context: AuthorMcpHandlerContext,
) => Promise<unknown>;
