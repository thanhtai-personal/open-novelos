import {
  Kind,
  getOperationAST,
  getVariableValues,
  parse,
  validate,
  valueFromASTUntyped,
  OperationTypeNode,
  type DocumentNode,
  type SelectionSetNode,
} from 'graphql';
import { graphqlReadSchema } from '@server/root/modules/story-query-graphql/story-query-graphql.schema';

export type StoryGraphqlQueryInput = {
  document: string;
  variables?: Record<string, unknown>;
  operationName?: string;
};

/**
 * Reject invalid arguments and expensive operations *before* author/project
 * lookup. Charge for DB lookups, page width and excerpt bytes, not just AST
 * field count. The AST must contain one named, read-only operation and no
 * fragments, directives, introspection, subscriptions or mutations.
 */
export function assertGraphqlReadQuery(input: StoryGraphqlQueryInput): {
  document: DocumentNode;
  variables: Record<string, unknown>;
  selectedFields: Set<string>;
  cost: number;
} {
  const deny = (): never => {
    throw new Error('GRAPHQL_QUERY_NOT_ALLOWED');
  };
  if (
    typeof input.document !== 'string' ||
    Buffer.byteLength(input.document, 'utf8') > 4096 ||
    (input.variables !== undefined &&
      (input.variables === null ||
        typeof input.variables !== 'object' ||
        Array.isArray(input.variables)))
  )
    return deny();
  const rawVariables = input.variables ?? {};
  let serialized = '';
  try {
    serialized = JSON.stringify(rawVariables);
  } catch {
    return deny();
  }
  if (
    typeof serialized !== 'string' ||
    Buffer.byteLength(serialized, 'utf8') > 4096
  )
    return deny();

  let document: DocumentNode;
  try {
    document = parse(input.document);
  } catch {
    return deny();
  }
  if (
    document.definitions.length !== 1 ||
    document.definitions[0].kind !== Kind.OPERATION_DEFINITION
  )
    return deny();
  const operation = getOperationAST(document, input.operationName);
  if (
    !operation ||
    operation.operation !== OperationTypeNode.QUERY ||
    !operation.name ||
    (input.operationName && input.operationName !== operation.name.value)
  )
    return deny();
  if (validate(graphqlReadSchema, document).length) return deny();

  // Coerce types, required values and variable defaults now instead of
  // deferring variable errors until after the authorized project lookup.
  const coerced = getVariableValues(
    graphqlReadSchema,
    operation.variableDefinitions ?? [],
    rawVariables,
    { maxErrors: 1 },
  );
  if ('errors' in coerced) return deny();
  const variables = coerced.coerced;
  const fields = new Set<string>();
  let count = 0;
  let aliases = 0;
  let cost = 0;
  const defaults: Record<string, number> = {
    chapters: 10,
    canon: 5,
    entities: 5,
    storyGraph: 8,
  };
  const walk = (selection: SelectionSetNode, depth: number): void => {
    if (depth > 5) return deny();
    for (const node of selection.selections) {
      if (node.kind !== Kind.FIELD) return deny();
      const field = node;
      if (field.name.value.startsWith('__') || field.directives?.length)
        return deny();
      count++;
      if (field.alias) aliases++;
      if (count > 30 || aliases > 4) return deny();
      fields.add(field.name.value);
      const args = new Map<string, unknown>();
      for (const arg of field.arguments ?? []) {
        args.set(arg.name.value, valueFromASTUntyped(arg.value, variables));
      }
      // Explicit null must not silently resolve to a default: the GraphQL
      // executor would otherwise pass null to the underlying pagination/RPC.
      if (args.has('first') && args.get('first') === null) return deny();
      if (args.has('maxChars') && args.get('maxChars') === null) return deny();
      if (args.has('offset') && args.get('offset') === null) return deny();
      const first = args.get('first') ?? defaults[field.name.value];
      if (defaults[field.name.value] !== undefined) {
        if (!Number.isInteger(first) || Number(first) < 1 || Number(first) > 20)
          return deny();
      }
      const query = args.get('query');
      if (
        defaults[field.name.value] !== undefined &&
        field.name.value !== 'chapters'
      ) {
        if (typeof query !== 'string' || !query.trim() || query.length > 1000)
          return deny();
      }
      const after = args.get('after');
      if (
        after !== undefined &&
        after !== null &&
        (typeof after !== 'string' ||
          after.length > (field.name.value === 'chapters' ? 600 : 1800))
      )
        return deny();
      const chapterNumber = args.get('chapterNumber');
      if (
        chapterNumber !== undefined &&
        (!Number.isInteger(chapterNumber) ||
          Number(chapterNumber) < 1 ||
          Number(chapterNumber) > 10000)
      )
        return deny();
      const maxChars =
        args.get('maxChars') ??
        (field.name.value === 'excerpt' ? 1500 : undefined);
      if (
        maxChars !== undefined &&
        (!Number.isInteger(maxChars) ||
          Number(maxChars) < 1 ||
          Number(maxChars) > 5000)
      )
        return deny();
      const offset = args.get('offset');
      if (
        offset !== undefined &&
        (!Number.isInteger(offset) ||
          Number(offset) < 0 ||
          Number(offset) > 1000000)
      )
        return deny();

      switch (field.name.value) {
        case 'chapters':
          cost += 6 + 2 * Number(first);
          break;
        case 'canon':
        case 'entities':
        case 'storyGraph':
          cost += 10 + 2 * Number(first);
          break;
        case 'document':
          cost += 14;
          break;
        case 'excerpt':
          cost += 8 + Math.ceil(Number(maxChars) / 250);
          break;
        case 'characterProjections':
          cost += 65; // Evidence and profile resolution can require several Cloud reads.
          break;
        case 'worldState':
          cost += 75;
          break;
        default:
          cost++;
      }
      if (cost > 100) return deny();
      if (field.selectionSet) walk(field.selectionSet, depth + 1);
    }
  };
  walk(operation.selectionSet, 1);
  return { document, variables, selectedFields: fields, cost };
}
