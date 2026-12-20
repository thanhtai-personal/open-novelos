# SelfHosted-native database migrations

This directory is intentionally separate from `database/migrations`, which is the historical Supabase migration stream.

- Never run the historical Supabase migration stream against plain SelfHosted PostgreSQL directly. The only supported path is `scripts/database/selfhosted-legacy.mjs`, which applies the stream through an audited compatibility transform (strips `auth.*`/`storage.*` references, RLS and policies; creates empty `anon`/`authenticated`/`service_role` roles; tracks history in `novelos_selfhosted_legacy_migrations`). Fresh-database order: `db:selfhosted:legacy:migrate` -> `db:selfhosted:migrate` -> `db:selfhosted:legacy:grants`. Native migrations own (and keep least-privilege grants on) the tables they create; the grants step covers only legacy-only tables.
- SelfHosted migrations must not create or reference `auth.users`, `auth.uid()`, `storage.*`, PostgREST roles, or Supabase-managed triggers.
- Supabase Auth remains the identity provider. Its user UUID is stored in `public.app_users.id` without a cross-database foreign key.
- Profile provisioning is performed idempotently by the NestJS API after it verifies the Supabase Auth identity.
- Migrations 001–004 create identity-adjacent tables, audit, landing settings and admin GPT API keys. Migration 005 adds the project/workspace root, knowledge-version ledger and GPT idempotency table; migration 006 adds workspace owner-transfer request state; migration 007 adds encrypted AI project credentials. User FKs point only to SelfHosted `app_users`.
- Runtime grants are conditional on the pre-created least-privilege role `novelos_app`; the migration does not create a superuser or expose PostgreSQL to the public network.
- Schema migrations use the temporary DBA connection `SELFHOSTED_ADMIN_DATABASE_URL`; the API runtime connection `SELFHOSTED_DATABASE_URL` must never be used for DDL.

Use the dedicated `db:selfhosted:plan`, `db:selfhosted:migrate`, and `db:selfhosted:verify` commands. The default is plan-only. Planning, applying and verifying migrations require `SELFHOSTED_ADMIN_DATABASE_URL`. Applying requires an explicit `--apply` flag. `SELFHOSTED_DATABASE_URL` is reserved for the API's least-privilege `novelos_app` role.


Topology on this branch is fixed: Supabase keeps Auth (and Storage); every application-data `from()`/`rpc()` call is served from SelfHosted PostgreSQL through the PostgREST-compatible client. There are no `SELFHOSTED_*_ENABLED` / `*_CUTOVER_READY` flags; `SELFHOSTED_DATABASE_URL` is required at startup.
