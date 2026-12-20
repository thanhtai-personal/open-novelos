# SelfHosted PostgreSQL service

`PostgresService` is the NestJS-owned connection boundary for business data on SelfHosted. Supabase Auth remains a separate identity provider.

## Activation

The service is intentionally opt-in. When `SELFHOSTED_DATABASE_URL` is unset, NestJS does not create a pool and existing Supabase-backed request paths continue to behave as before. Calling `query()` or `transaction()` without an initialized SelfHosted pool fails with HTTP 503; it never silently falls back to Supabase.

When the URL is set, application startup validates the PostgreSQL URL, opens a bounded `pg.Pool`, and verifies connectivity with `SELECT 1`. A failed initial connection fails application startup rather than accepting traffic with a broken business database. NestJS shutdown closes the pool.

## Pool settings

| Variable | Default | Limit / purpose |
|---|---:|---|
| `SELFHOSTED_PG_POOL_MAX` | 8 | Capped at 20 connections per API process |
| `SELFHOSTED_PG_POOL_IDLE_TIMEOUT_MS` | 30000 | Idle connection retirement |
| `SELFHOSTED_PG_POOL_CONNECTION_TIMEOUT_MS` | 5000 | Connection acquisition timeout |
| `SELFHOSTED_PG_STATEMENT_TIMEOUT_MS` | 30000 | Server-side statement timeout |

Choose pool limits based on the total number of API replicas and PostgreSQL's connection budget. The cap is per process, not global.

## Usage contract

- Use `query(sql, values)` with positional parameters; never interpolate untrusted values into SQL strings.
- Use `transaction(async (client) => ...)` for operations that must commit or roll back atomically.
- Keep repositories responsible for domain-specific SQL. Controllers and business services should not assemble ad-hoc SQL.
- Do not enable the connection in production until the SelfHosted schema, role grants, data migration, authorization replacement, and rollback plan have passed their gates.
- Do not run the existing Supabase migration runner against SelfHosted. Its migration set still contains Supabase-specific Auth, Storage, and RLS dependencies.
