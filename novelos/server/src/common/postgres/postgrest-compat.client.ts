import { types as pgTypes, type Pool, type QueryResult } from 'pg';

/**
 * Minimal supabase-js (PostgREST) query-builder compatible client over a pg Pool.
 * Only the subset used by NovelOS data-access code is implemented:
 * from().select/insert/update/upsert/delete with eq/neq/gt/gte/lt/lte/like/ilike/is/in/not/or/
 * contains/containedBy/overlaps/match/filter, order/limit/range, single/maybeSingle/returns/
 * throwOnError, count (+head), many-to-one / one-to-many embeds, and rpc().
 * Everything else must keep using the real Supabase client (auth, storage).
 */

export interface CompatError {
  message: string;
  code: string;
  details: string | null;
  hint: string | null;
}

export interface CompatResult {
  data: unknown;
  error: CompatError | null;
  count: number | null;
  status: number;
  statusText: string;
}

type Row = Record<string, unknown>;
type Filter =
  | {
      kind: 'cond';
      column: string;
      op: string;
      value: unknown;
      negate: boolean;
    }
  | { kind: 'group'; mode: 'or' | 'and'; items: Filter[]; negate: boolean };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const COLUMN = /^[A-Za-z_][A-Za-z0-9_]*(?:->>?[A-Za-z0-9_]+)*$/;

function ident(value: string): string {
  if (!IDENT.test(value)) throw new Error(`Unsupported identifier: ${value}`);
  return `"${value}"`;
}

function fail(message: string, code = 'PGRST000'): CompatError {
  return { message, code, details: null, hint: null };
}

function toCompatError(error: unknown): CompatError {
  const pgError = error as {
    message?: string;
    code?: string;
    detail?: string;
    hint?: string;
  };
  return {
    message: pgError?.message ?? String(error),
    code: pgError?.code ?? 'PGRST000',
    details: pgError?.detail ?? null,
    hint: pgError?.hint ?? null,
  };
}

function isoTimestamp(raw: string): string {
  const withT = raw.replace(' ', 'T');
  return /[+-]\d{2}$/.test(withT) ? `${withT}:00` : withT;
}

/** PostgREST-like JSON typing: bigint/numeric as numbers, timestamps as ISO strings. */
export const compatTypeParsers = {
  getTypeParser(oid: number, format?: 'text' | 'binary') {
    if (oid === 20 || oid === 1700) return (value: string) => Number(value);
    if (oid === 1184) return (value: string) => isoTimestamp(value);
    if (oid === 1114) return (value: string) => value.replace(' ', 'T');
    return pgTypes.getTypeParser(oid, format ?? 'text');
  },
};

interface ColumnInfo {
  dataType: string;
  udt: string;
}
interface ForeignKey {
  name: string;
  src: string;
  dst: string;
  srcCols: string[];
  dstCols: string[];
}
interface TableInfo {
  columns: Map<string, ColumnInfo>;
  primaryKey: string[];
  foreignKeys: ForeignKey[];
}
const EMPTY_TABLE_INFO: TableInfo = {
  columns: new Map(),
  primaryKey: [],
  foreignKeys: [],
};
interface FunctionInfo {
  names: string[];
  types: string[];
  retset: boolean;
  typtype: string;
  typname: string;
}

class Params {
  readonly values: unknown[] = [];
  add(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }
}

function splitTopLevel(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = '';
  for (const char of input) {
    if (char === '"') quoted = !quoted;
    if (!quoted) {
      if (char === '(' || char === '{') depth += 1;
      if (char === ')' || char === '}') depth -= 1;
      if (char === ',' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
    }
    current += char;
  }
  if (current.trim()) parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function unquote(value: string): string {
  return value.startsWith('"') && value.endsWith('"')
    ? value.slice(1, -1).replace(/\\"/g, '"')
    : value;
}

function parseFilterString(input: string): Filter[] {
  return splitTopLevel(input).map((part): Filter => {
    const group = /^(not\.)?(and|or)\((.*)\)$/s.exec(part);
    if (group) {
      return {
        kind: 'group',
        mode: group[2] as 'and' | 'or',
        items: parseFilterString(group[3]),
        negate: Boolean(group[1]),
      };
    }
    const match = /^([^.]+)\.(not\.)?([a-z]+)\.(.*)$/s.exec(part);
    if (!match) throw new Error(`Unsupported filter expression: ${part}`);
    const [, column, not, op, raw] = match;
    let value: unknown = raw;
    if (op === 'in')
      value = splitTopLevel(raw.replace(/^\(/, '').replace(/\)$/, '')).map(
        unquote,
      );
    else value = unquote(raw);
    if ((op === 'like' || op === 'ilike') && typeof value === 'string')
      value = value.replace(/\*/g, '%');
    return { kind: 'cond', column, op, value, negate: Boolean(not) };
  });
}

interface SelectItem {
  alias: string | null;
  name: string;
  hint: string | null;
  children: SelectItem[] | null;
}

function parseSelect(input: string): SelectItem[] {
  return splitTopLevel(input).map((part) => {
    if (part === '*')
      return { alias: null, name: '*', hint: null, children: null };
    const match =
      /^(?:([A-Za-z_][A-Za-z0-9_]*):)?([A-Za-z_][A-Za-z0-9_>-]*)(?:!([A-Za-z_][A-Za-z0-9_]*))?(?:\((.*)\))?$/s.exec(
        part,
      );
    if (!match) throw new Error(`Unsupported select item: ${part}`);
    const [, alias, name, hint, inner] = match;
    return {
      alias: alias ?? null,
      name,
      hint: hint ?? null,
      children: inner === undefined ? null : parseSelect(inner || '*'),
    };
  });
}

class CompatSchema {
  private readonly tables = new Map<string, Promise<TableInfo>>();
  private readonly functions = new Map<string, Promise<FunctionInfo[]>>();
  constructor(private readonly pool: Pool) {}

  table(name: string): Promise<TableInfo> {
    let cached = this.tables.get(name);
    if (!cached) {
      cached = this.loadTable(name);
      cached.catch(() => this.tables.delete(name));
      this.tables.set(name, cached);
    }
    return cached;
  }

  private async loadTable(name: string): Promise<TableInfo> {
    ident(name);
    const columns = await this.pool.query<{
      column_name: string;
      data_type: string;
      udt_name: string;
    }>(
      "select column_name, data_type, udt_name from information_schema.columns where table_schema = 'public' and table_name = $1",
      [name],
    );
    const primary = await this.pool.query<{ attname: string }>(
      `select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
       where i.indrelid = to_regclass($1) and i.indisprimary`,
      [`public.${name}`],
    );
    const foreign = await this.pool.query<{
      conname: string;
      src: string;
      dst: string;
      src_cols: string[];
      dst_cols: string[];
    }>(
      `select c.conname, s.relname as src, d.relname as dst,
         (select array_agg(a.attname order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) as src_cols,
         (select array_agg(a.attname order by k.ord) from unnest(c.confkey) with ordinality k(attnum, ord)
            join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.attnum) as dst_cols
       from pg_constraint c
       join pg_class s on s.oid = c.conrelid join pg_class d on d.oid = c.confrelid
       join pg_namespace n on n.oid = s.relnamespace
       where c.contype = 'f' and n.nspname = 'public' and (s.relname = $1 or d.relname = $1)`,
      [name],
    );
    return {
      columns: new Map(
        columns.rows.map((r) => [
          r.column_name,
          { dataType: r.data_type, udt: r.udt_name },
        ]),
      ),
      primaryKey: primary.rows.map((r) => r.attname),
      foreignKeys: foreign.rows.map((r) => ({
        name: r.conname,
        src: r.src,
        dst: r.dst,
        srcCols: r.src_cols,
        dstCols: r.dst_cols,
      })),
    };
  }

  functionOverloads(name: string): Promise<FunctionInfo[]> {
    let cached = this.functions.get(name);
    if (!cached) {
      cached = this.loadFunction(name);
      cached.catch(() => this.functions.delete(name));
      this.functions.set(name, cached);
    }
    return cached;
  }

  private async loadFunction(name: string): Promise<FunctionInfo[]> {
    ident(name);
    const result = await this.pool.query<{
      names: string[] | null;
      types: string[] | null;
      retset: boolean;
      typtype: string;
      typname: string;
    }>(
      `select p.proargnames as names,
         (select coalesce(array_agg(format_type(o, null) order by ord), '{}') from unnest(p.proargtypes::oid[]) with ordinality u(o, ord)) as types,
         p.proretset as retset, t.typtype, t.typname
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
       where n.nspname = 'public' and p.proname = $1`,
      [name],
    );
    return result.rows.map((r) => ({
      names: (r.names ?? []).slice(0, (r.types ?? []).length),
      types: r.types ?? [],
      retset: r.retset,
      typtype: r.typtype,
      typname: r.typname,
    }));
  }
}

function jsonColumn(info: ColumnInfo | undefined): boolean {
  return info?.dataType === 'json' || info?.dataType === 'jsonb';
}

function bindValue(value: unknown, info: ColumnInfo | undefined): unknown {
  if (
    value !== null &&
    typeof value === 'object' &&
    !(value instanceof Date) &&
    jsonColumn(info)
  ) {
    return JSON.stringify(value);
  }
  return value;
}

function columnExpression(alias: string, column: string): string {
  if (!COLUMN.test(column))
    throw new Error(`Unsupported column reference: ${column}`);
  const [base, ...rest] = column.split(/(->>?)/);
  let expr = `${alias}.${ident(base)}`;
  for (let i = 0; i < rest.length; i += 2) {
    expr += `${rest[i]}'${rest[i + 1].replace(/'/g, "''")}'`;
  }
  return expr;
}

abstract class Thenable implements PromiseLike<CompatResult> {
  protected abstract execute(): Promise<CompatResult>;
  then<A = CompatResult, B = never>(
    onfulfilled?: ((value: CompatResult) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

type Mutation = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

class QueryBuilder extends Thenable {
  private action: Mutation = 'select';
  private columns = '*';
  private selectCalled = false;
  private payload: Row[] | Row | null = null;
  private filters: Filter[] = [];
  private orders: Array<{
    column: string;
    ascending: boolean;
    nulls?: 'first' | 'last';
  }> = [];
  private limitValue: number | null = null;
  private offsetValue = 0;
  private countMode = false;
  private head = false;
  private shape: 'many' | 'single' | 'maybe' = 'many';
  private throwOnErrorFlag = false;
  private conflict: string[] | null = null;
  private ignoreDuplicates = false;

  /**
   * `relation` lets a builder read from a set-returning function instead of a
   * table (PostgREST `rpc(...).select(...).eq(...)`). It registers the call's
   * parameters on the shared Params and returns the inner SELECT sql.
   */
  constructor(
    private readonly pool: Pool,
    private readonly schema: CompatSchema,
    private readonly table: string,
    private readonly relation?: (params: Params) => Promise<string>,
  ) {
    super();
  }

  select(columns = '*', options?: { count?: string; head?: boolean }): this {
    this.columns = columns;
    this.selectCalled = true;
    this.countMode = Boolean(options?.count);
    this.head = Boolean(options?.head);
    return this;
  }
  insert(values: Row | Row[]): this {
    this.action = 'insert';
    this.payload = values;
    return this;
  }
  update(values: Row): this {
    this.action = 'update';
    this.payload = values;
    return this;
  }
  upsert(
    values: Row | Row[],
    options?: { onConflict?: string; ignoreDuplicates?: boolean },
  ): this {
    this.action = 'upsert';
    this.payload = values;
    this.conflict = options?.onConflict
      ? options.onConflict.split(',').map((c) => c.trim())
      : null;
    this.ignoreDuplicates = Boolean(options?.ignoreDuplicates);
    return this;
  }
  delete(): this {
    this.action = 'delete';
    return this;
  }

  private cond(
    column: string,
    op: string,
    value: unknown,
    negate = false,
  ): this {
    this.filters.push({ kind: 'cond', column, op, value, negate });
    return this;
  }
  eq(c: string, v: unknown): this {
    return this.cond(c, 'eq', v);
  }
  neq(c: string, v: unknown): this {
    return this.cond(c, 'neq', v);
  }
  gt(c: string, v: unknown): this {
    return this.cond(c, 'gt', v);
  }
  gte(c: string, v: unknown): this {
    return this.cond(c, 'gte', v);
  }
  lt(c: string, v: unknown): this {
    return this.cond(c, 'lt', v);
  }
  lte(c: string, v: unknown): this {
    return this.cond(c, 'lte', v);
  }
  like(c: string, v: string): this {
    return this.cond(c, 'like', v);
  }
  ilike(c: string, v: string): this {
    return this.cond(c, 'ilike', v);
  }
  is(c: string, v: unknown): this {
    return this.cond(c, 'is', v);
  }
  in(c: string, v: unknown[]): this {
    return this.cond(c, 'in', v);
  }
  contains(c: string, v: unknown): this {
    return this.cond(c, 'cs', v);
  }
  containedBy(c: string, v: unknown): this {
    return this.cond(c, 'cd', v);
  }
  overlaps(c: string, v: unknown): this {
    return this.cond(c, 'ov', v);
  }
  not(c: string, op: string, v: unknown): this {
    return this.cond(c, op, v, true);
  }
  filter(c: string, op: string, v: unknown): this {
    return this.cond(c, op, v);
  }
  match(query: Record<string, unknown>): this {
    for (const [column, value] of Object.entries(query))
      this.cond(column, 'eq', value);
    return this;
  }
  or(expression: string): this {
    this.filters.push({
      kind: 'group',
      mode: 'or',
      items: parseFilterString(expression),
      negate: false,
    });
    return this;
  }
  order(
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean },
  ): this {
    this.orders.push({
      column,
      ascending: options?.ascending !== false,
      nulls:
        options?.nullsFirst === undefined
          ? undefined
          : options.nullsFirst
            ? 'first'
            : 'last',
    });
    return this;
  }
  limit(count: number): this {
    this.limitValue = count;
    return this;
  }
  range(from: number, to: number): this {
    this.offsetValue = from;
    this.limitValue = to - from + 1;
    return this;
  }
  single(): this {
    this.shape = 'single';
    return this;
  }
  maybeSingle(): this {
    this.shape = 'maybe';
    return this;
  }
  returns(): this {
    return this;
  }
  abortSignal(): this {
    return this;
  }
  throwOnError(): this {
    this.throwOnErrorFlag = true;
    return this;
  }

  private compileFilter(
    filter: Filter,
    alias: string,
    params: Params,
    info: TableInfo,
  ): string {
    if (filter.kind === 'group') {
      const inner = filter.items.map((item) =>
        this.compileFilter(item, alias, params, info),
      );
      const sql = inner.length
        ? `(${inner.join(filter.mode === 'or' ? ' or ' : ' and ')})`
        : 'true';
      return filter.negate ? `not ${sql}` : sql;
    }
    const col = columnExpression(alias, filter.column);
    const baseColumn = filter.column.split(/->/)[0];
    const colInfo = info.columns.get(baseColumn);
    const value = filter.value;
    let sql: string;
    switch (filter.op) {
      case 'eq':
        sql = `${col} = ${params.add(value)}`;
        break;
      case 'neq':
        sql = `${col} <> ${params.add(value)}`;
        break;
      case 'gt':
        sql = `${col} > ${params.add(value)}`;
        break;
      case 'gte':
        sql = `${col} >= ${params.add(value)}`;
        break;
      case 'lt':
        sql = `${col} < ${params.add(value)}`;
        break;
      case 'lte':
        sql = `${col} <= ${params.add(value)}`;
        break;
      case 'like':
        sql = `${col} like ${params.add(value)}`;
        break;
      case 'ilike':
        sql = `${col} ilike ${params.add(value)}`;
        break;
      case 'is': {
        const word = String(value).toLowerCase();
        if (!['null', 'true', 'false', 'unknown'].includes(word))
          throw new Error(`Unsupported is value: ${word}`);
        sql = `${col} is ${word}`;
        break;
      }
      case 'in': {
        // PostgREST also accepts the string form `("A","B")` (used with .not()).
        const list = Array.isArray(value)
          ? value
          : typeof value === 'string'
            ? splitTopLevel(value.replace(/^\(/, '').replace(/\)$/, '')).map(
                unquote,
              )
            : [];
        sql = list.length ? `${col} = any(${params.add(list)})` : 'false';
        break;
      }
      case 'cs':
        sql = `${col} @> ${params.add(bindValue(value, colInfo))}`;
        break;
      case 'cd':
        sql = `${col} <@ ${params.add(bindValue(value, colInfo))}`;
        break;
      case 'ov':
        sql = `${col} && ${params.add(value)}`;
        break;
      default:
        throw new Error(`Unsupported filter operator: ${filter.op}`);
    }
    return filter.negate ? `not (${sql})` : sql;
  }

  private async compileSelectList(
    items: SelectItem[],
    table: string,
    alias: string,
    depth: number,
    innerConditions: string[],
  ): Promise<string> {
    const info = await this.schema.table(table);
    const expressions: string[] = [];
    for (const item of items) {
      if (item.children === null) {
        if (item.name === '*') expressions.push(`${alias}.*`);
        else
          expressions.push(
            `${columnExpression(alias, item.name)} as ${ident(item.alias ?? item.name.split(/->>?/).pop() ?? item.name)}`,
          );
        continue;
      }
      const targetAlias = `e${depth}_${expressions.length}`;
      const outKey = item.alias ?? item.name;
      const inner = item.hint === 'inner';
      const hinted = item.hint && !inner ? item.hint : null;
      const forward = info.foreignKeys.find(
        (fk) =>
          fk.src === table &&
          fk.dst === item.name &&
          (!hinted || fk.name === hinted || fk.srcCols.includes(hinted)),
      );
      const reverse = info.foreignKeys.find(
        (fk) =>
          fk.dst === table &&
          fk.src === item.name &&
          (!hinted || fk.name === hinted || fk.srcCols.includes(hinted)),
      );
      const fk = forward ?? reverse;
      if (!fk)
        throw new Error(
          `No foreign key relationship between ${table} and ${item.name}`,
        );
      const toOne = Boolean(forward);
      const joinSql = (toOne ? fk.srcCols : fk.dstCols)
        .map(
          (col, i) =>
            `${targetAlias}.${ident((toOne ? fk.dstCols : fk.srcCols)[i])} = ${alias}.${ident(col)}`,
        )
        .join(' and ');
      const inside = await this.compileSelectList(
        item.children,
        item.name,
        targetAlias,
        depth + 1,
        [],
      );
      const subquery = `select ${inside} from public.${ident(item.name)} as ${targetAlias} where ${joinSql}`;
      if (toOne) {
        expressions.push(
          `(select to_jsonb(x) from (${subquery} limit 1) x) as ${ident(outKey)}`,
        );
        if (inner)
          innerConditions.push(
            `exists (select 1 from public.${ident(item.name)} as ${targetAlias} where ${joinSql})`,
          );
      } else {
        expressions.push(
          `coalesce((select jsonb_agg(to_jsonb(x)) from (${subquery}) x), '[]'::jsonb) as ${ident(outKey)}`,
        );
        if (inner)
          innerConditions.push(
            `exists (select 1 from public.${ident(item.name)} as ${targetAlias} where ${joinSql})`,
          );
      }
    }
    return expressions.join(', ') || `${alias}.*`;
  }

  protected async execute(): Promise<CompatResult> {
    try {
      const result = await this.run();
      if (this.throwOnErrorFlag && result.error) {
        throw Object.assign(new Error(result.error.message), result.error);
      }
      return result;
    } catch (error) {
      if (this.throwOnErrorFlag) throw error;
      return {
        data: null,
        error: toCompatError(error),
        count: null,
        status: 400,
        statusText: 'Bad Request',
      };
    }
  }

  private async run(): Promise<CompatResult> {
    const params = new Params();
    const relationSql = this.relation ? await this.relation(params) : null;
    const info = relationSql
      ? EMPTY_TABLE_INFO
      : await this.schema.table(this.table);
    if (!relationSql && info.columns.size === 0) {
      return {
        data: null,
        error: {
          message: `relation "public.${this.table}" does not exist`,
          code: '42P01',
          details: null,
          hint: null,
        },
        count: null,
        status: 404,
        statusText: 'Not Found',
      };
    }
    const table = `public.${ident(this.table)}`;
    const returning = this.action === 'select' || this.selectCalled;
    const whereSql = (alias: string) =>
      this.filters.length
        ? ` where ${this.filters.map((f) => this.compileFilter(f, alias, params, info)).join(' and ')}`
        : '';

    let source: string;
    let cte = '';
    if (this.action === 'select') {
      source = relationSql ? `(${relationSql}) as b` : `${table} as b`;
    } else {
      const mutationSql = this.compileMutation(info, params, table, whereSql);
      if (!returning) {
        await this.pool.query({
          text: mutationSql,
          values: params.values,
          types: compatTypeParsers,
        });
        return {
          data: null,
          error: null,
          count: null,
          status: 204,
          statusText: 'No Content',
        };
      }
      source = 'm as b';
      cte = `with m as (${mutationSql}) `;
    }

    const innerConditions: string[] = [];
    const list = await this.compileSelectList(
      parseSelect(this.columns || '*'),
      this.table,
      'b',
      0,
      innerConditions,
    );
    let where = this.action === 'select' ? whereSql('b') : '';
    if (innerConditions.length)
      where += `${where ? ' and' : ' where'} ${innerConditions.join(' and ')}`;

    let count: number | null = null;
    if (this.countMode && this.action === 'select') {
      const countResult = await this.pool.query({
        text: `select count(*)::bigint as n from ${source}${where}`,
        values: params.values.slice(),
        types: compatTypeParsers,
      });
      count = Number(countResult.rows[0].n);
      if (this.head)
        return {
          data: null,
          error: null,
          count,
          status: 200,
          statusText: 'OK',
        };
    }

    const orderSql = this.orders.length
      ? ` order by ${this.orders.map((o) => `${columnExpression('b', o.column)} ${o.ascending ? 'asc' : 'desc'}${o.nulls ? ` nulls ${o.nulls}` : ''}`).join(', ')}`
      : '';
    const limitSql =
      (this.limitValue !== null
        ? ` limit ${Math.max(0, Math.floor(this.limitValue))}`
        : '') +
      (this.offsetValue
        ? ` offset ${Math.max(0, Math.floor(this.offsetValue))}`
        : '');
    const text = `${cte}select ${list} from ${source}${where}${orderSql}${limitSql}`;
    const result: QueryResult<Row> = await this.pool.query({
      text,
      values: params.values,
      types: compatTypeParsers,
    });
    return this.shapeResult(
      result.rows,
      count ?? (this.countMode ? result.rows.length : null),
    );
  }

  private shapeResult(rows: Row[], count: number | null): CompatResult {
    if (this.shape === 'many')
      return { data: rows, error: null, count, status: 200, statusText: 'OK' };
    if (rows.length === 1 || (this.shape === 'maybe' && rows.length === 0)) {
      return {
        data: rows[0] ?? null,
        error: null,
        count,
        status: 200,
        statusText: 'OK',
      };
    }
    return {
      data: null,
      error: {
        message: 'JSON object requested, multiple (or no) rows returned',
        code: 'PGRST116',
        details: `The result contains ${rows.length} rows`,
        hint: null,
      },
      count,
      status: 406,
      statusText: 'Not Acceptable',
    };
  }

  private compileMutation(
    info: TableInfo,
    params: Params,
    table: string,
    whereSql: (alias: string) => string,
  ): string {
    if (this.action === 'delete')
      return `delete from ${table} as t${whereSql('t')} returning t.*`;
    const rows = Array.isArray(this.payload)
      ? this.payload
      : [this.payload ?? {}];
    if (this.action === 'update') {
      const entries = Object.entries(rows[0]).filter(
        ([, value]) => value !== undefined,
      );
      if (entries.length === 0) throw new Error('Empty update payload');
      const sets = entries.map(
        ([column, value]) =>
          `${ident(column)} = ${params.add(bindValue(value, info.columns.get(column)))}`,
      );
      return `update ${table} as t set ${sets.join(', ')}${whereSql('t')} returning t.*`;
    }
    if (rows.length === 0) throw new Error('Empty insert payload');
    const columns = [
      ...new Set(
        rows.flatMap((row) =>
          Object.keys(row).filter((key) => row[key] !== undefined),
        ),
      ),
    ];
    const valuesSql = rows
      .map((row) =>
        columns.length
          ? `(${columns.map((column) => (row[column] === undefined ? 'default' : params.add(bindValue(row[column], info.columns.get(column))))).join(', ')})`
          : '(default)',
      )
      .join(', ');
    const head = columns.length
      ? `insert into ${table} (${columns.map(ident).join(', ')}) values ${valuesSql}`
      : `insert into ${table} default values`;
    if (this.action === 'insert') return `${head} returning *`;
    const target = this.conflict ?? info.primaryKey;
    if (target.length === 0)
      throw new Error(`No conflict target for upsert on ${this.table}`);
    const conflictSql = `on conflict (${target.map(ident).join(', ')})`;
    const updatable = columns.filter((column) => !target.includes(column));
    if (this.ignoreDuplicates)
      return `${head} ${conflictSql} do nothing returning *`;
    const updateSql = updatable.length
      ? updatable
          .map((column) => `${ident(column)} = excluded.${ident(column)}`)
          .join(', ')
      : `${ident(target[0])} = excluded.${ident(target[0])}`;
    return `${head} ${conflictSql} do update set ${updateSql} returning *`;
  }
}

class RpcBuilder extends Thenable {
  private shape: 'many' | 'single' | 'maybe' = 'many';
  private throwOnErrorFlag = false;
  constructor(
    private readonly pool: Pool,
    private readonly schema: CompatSchema,
    private readonly name: string,
    private readonly args: Row,
    private readonly options?: { count?: string; head?: boolean },
  ) {
    super();
  }
  single(): this {
    this.shape = 'single';
    return this;
  }
  maybeSingle(): this {
    this.shape = 'maybe';
    return this;
  }
  returns(): this {
    return this;
  }
  throwOnError(): this {
    this.throwOnErrorFlag = true;
    return this;
  }

  /**
   * PostgREST lets a set-returning rpc() be filtered like a table:
   * rpc(fn, args).select(cols).eq(...).order(...).range(...). Serve that by
   * querying the function result as a subquery.
   */
  select(
    columns = '*',
    options?: { count?: string; head?: boolean },
  ): QueryBuilder {
    const query = new QueryBuilder(
      this.pool,
      this.schema,
      this.name,
      async (params) => {
        const resolved = await this.resolveCall(params);
        if (!resolved) throw this.notFoundError();
        if (
          !(
            resolved.fn.typtype === 'c' ||
            resolved.fn.retset ||
            resolved.fn.typname === 'record'
          )
        ) {
          throw new Error(
            `rpc ${this.name} does not return rows; select() is not supported`,
          );
        }
        return `select * from ${resolved.call}`;
      },
    );
    query.select(columns, {
      count: options?.count ?? this.options?.count,
      head: options?.head ?? this.options?.head,
    });
    if (this.throwOnErrorFlag) query.throwOnError();
    return query;
  }

  private notFoundError(): Error {
    const provided = Object.keys(this.args).filter(
      (key) => this.args[key] !== undefined,
    );
    return Object.assign(
      new Error(
        `Could not find the function public.${this.name}(${provided.join(', ')}) in the schema cache`,
      ),
      { code: 'PGRST202' },
    );
  }

  /** Picks the matching overload and renders `public.fn(arg => $n::type, ...)`. */
  private async resolveCall(
    params: Params,
  ): Promise<{ fn: FunctionInfo; call: string } | null> {
    const provided = Object.keys(this.args).filter(
      (key) => this.args[key] !== undefined,
    );
    const overloads = await this.schema.functionOverloads(this.name);
    const candidates = overloads
      .filter((fn) => provided.every((key) => fn.names.includes(key)))
      .sort((a, b) => a.names.length - b.names.length);
    const fn = candidates[0];
    if (!fn) return null;
    const argSql = provided
      .map((key) => {
        const type = fn.types[fn.names.indexOf(key)];
        const raw = this.args[key];
        const value =
          raw !== null &&
          typeof raw === 'object' &&
          !(raw instanceof Date) &&
          /^jsonb?$/.test(type)
            ? JSON.stringify(raw)
            : raw;
        return `${ident(key)} => ${params.add(value)}::${type}`;
      })
      .join(', ');
    return { fn, call: `public.${ident(this.name)}(${argSql})` };
  }

  protected async execute(): Promise<CompatResult> {
    try {
      const result = await this.run();
      if (this.throwOnErrorFlag && result.error)
        throw Object.assign(new Error(result.error.message), result.error);
      return result;
    } catch (error) {
      if (this.throwOnErrorFlag) throw error;
      return {
        data: null,
        error: toCompatError(error),
        count: null,
        status: 400,
        statusText: 'Bad Request',
      };
    }
  }

  private async run(): Promise<CompatResult> {
    const params = new Params();
    const resolved = await this.resolveCall(params);
    if (!resolved) {
      return {
        data: null,
        error: fail(this.notFoundError().message, 'PGRST202'),
        count: null,
        status: 404,
        statusText: 'Not Found',
      };
    }
    const { fn, call } = resolved;
    const composite =
      fn.typtype === 'c' || fn.retset || fn.typname === 'record';
    const text =
      fn.typname === 'void'
        ? `select ${call}`
        : composite
          ? `select * from ${call}`
          : `select ${call} as r`;
    const result = await this.pool.query<Row>({
      text,
      values: params.values,
      types: compatTypeParsers,
    });
    if (fn.typname === 'void')
      return {
        data: null,
        error: null,
        count: null,
        status: 204,
        statusText: 'No Content',
      };
    if (fn.retset) {
      const scalarSet = fn.typtype !== 'c' && fn.typname !== 'record';
      return this.shapeRows(
        scalarSet
          ? result.rows.map((r) => Object.values(r)[0] as Row)
          : result.rows,
      );
    }
    const row = result.rows[0];
    if (!row)
      return {
        data: null,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      };
    const data = composite ? row : row.r;
    return { data, error: null, count: null, status: 200, statusText: 'OK' };
  }

  private shapeRows(rows: Row[]): CompatResult {
    if (this.shape === 'many')
      return {
        data: rows,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      };
    if (rows.length === 1 || (this.shape === 'maybe' && rows.length === 0)) {
      return {
        data: rows[0] ?? null,
        error: null,
        count: null,
        status: 200,
        statusText: 'OK',
      };
    }
    return {
      data: null,
      error: {
        message: 'JSON object requested, multiple (or no) rows returned',
        code: 'PGRST116',
        details: `The result contains ${rows.length} rows`,
        hint: null,
      },
      count: null,
      status: 406,
      statusText: 'Not Acceptable',
    };
  }
}

export class PostgrestCompatClient {
  private readonly schema: CompatSchema;
  constructor(private readonly pool: Pool) {
    this.schema = new CompatSchema(pool);
  }
  from(table: string): QueryBuilder {
    return new QueryBuilder(this.pool, this.schema, table);
  }
  rpc(
    name: string,
    args: Row = {},
    options?: { count?: string; head?: boolean },
  ): RpcBuilder {
    return new RpcBuilder(this.pool, this.schema, name, args, options);
  }
}

/**
 * Returns a client that serves from()/rpc() from PostgreSQL and lazily delegates
 * every other member (auth, storage, ...) to the real Supabase client.
 */
export function withCompatTables<T extends object>(
  compat: PostgrestCompatClient,
  realFactory: () => T,
): T {
  let real: T | null = null;
  const target = {} as T;
  return new Proxy(target, {
    get(_target, property) {
      if (property === 'from') return (table: string) => compat.from(table);
      if (property === 'rpc')
        return (
          name: string,
          args?: Row,
          options?: { count?: string; head?: boolean },
        ) => compat.rpc(name, args, options);
      real ??= realFactory();
      const value = Reflect.get(real, property) as unknown;
      return typeof value === 'function'
        ? (value as (...a: unknown[]) => unknown).bind(real)
        : value;
    },
  });
}
