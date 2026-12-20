# NovelOS

NovelOS is a source-available workspace for long-form fiction: each story
project is an independent world with its own canon, characters, outline,
manuscript, and review workflow (raw → approved → public). The application
source lives in `novelos/` (web client, NestJS API, engine, CLI, skills).

Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE) —
noncommercial use only.

## Quickstart (local development)

Requirements: Node.js 22 (see `.node-version`) and npm.

```bash
git clone https://github.com/thanhtai-personal/open-novelos.git
cd open-novelos

# Install dependencies (web and server are separate packages)
npm --prefix novelos/web ci
npm --prefix novelos/server ci

# Configure environment from the examples
cp novelos/server/.env.example novelos/server/.env
cp novelos/web/.env.example novelos/web/.env
# Edit both .env files: database URL, Supabase Auth keys, base URLs.

# Build
npm run web:build
npm run server:build

# Run (two terminals)
npm run server:dev   # API on http://localhost:3056
npm run web:dev      # Web on http://localhost:5656
```

## Self-hosting status — read before deploying

This snapshot is **not yet a turnkey self-hosted release**:

- Application data uses self-hosted PostgreSQL (`SELFHOSTED_DATABASE_URL`),
  with migrations and bootstrap scripts under `novelos/server/scripts/database/`
  (`db:fresh:*`, `db:selfhosted:*` in `novelos/server/package.json`).
- Authentication and storage still depend on an external **Supabase** project
  (`SUPABASE_URL`, anon/service keys in `novelos/server/.env.example`;
  `VITE_SUPABASE_*` in `novelos/web/.env.example`). There is no local
  auth provider, demo seed, or admin bootstrap yet — the first author
  account is provisioned through Supabase identity.
- Docker Compose files live in `novelos/infra/selfhosted/` (`api/`,
  `postgres/`). The API compose file reads `novelos/server/.env` by default;
  override with `NOVELOS_SERVER_ENV_FILE` (use a separate env file without
  the DBA bootstrap credentials for the API container if you prefer). The
  API compose file forces `NODE_ENV=production`, overriding the development
  value in the server `.env` example. Both compose files expect an external
  Docker network named `novelos-internal`, and both publish ports on
  loopback only (`127.0.0.1:3056` API, `127.0.0.1:5432` PostgreSQL).
- Never commit real `.env` files or credentials.

### Self-hosted database + API bring-up order

```bash
# 1. Shared external network (once; both compose files require it)
docker network create novelos-internal

# 2. PostgreSQL credentials: create novelos/infra/selfhosted/postgres/.env
#    with POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB (compose fails fast
#    if any is unset). They only apply when the novelos_pgdata volume is
#    first initialized.
docker compose -f novelos/infra/selfhosted/postgres/compose.yaml up -d
#    Wait until the container reports healthy (pg_isready healthcheck).

# 3. In novelos/server/.env set SELFHOSTED_ADMIN_DATABASE_URL (credentials
#    matching POSTGRES_* above), NOVELOS_APP_DATABASE_PASSWORD (>= 24
#    chars) and SELFHOSTED_DATABASE_URL (role novelos_app). The db:* scripts
#    run on the host, where PostgreSQL is at 127.0.0.1:5432, so override
#    the host part in your shell (shell variables win over server/.env):
export SELFHOSTED_ADMIN_DATABASE_URL=postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@127.0.0.1:5432/<POSTGRES_DB>

# 4. Runtime role first: migrations only grant to novelos_app if it exists.
npm --prefix novelos/server run db:selfhosted:role:plan
npm --prefix novelos/server run db:selfhosted:role:apply

# 5. Migrations: legacy stream, then native stream, then legacy grants.
npm --prefix novelos/server run db:selfhosted:legacy:migrate
npm --prefix novelos/server run db:selfhosted:migrate
npm --prefix novelos/server run db:selfhosted:legacy:grants
npm --prefix novelos/server run db:selfhosted:verify

# 6. API (its SELFHOSTED_DATABASE_URL in server/.env uses host "postgres",
#    resolved on the novelos-internal network).
docker compose -f novelos/infra/selfhosted/api/compose.yaml up -d --build
```

Optional server variables (AI platform keys, GitHub/Notion OAuth, payment
webhook, analytics/tuning knobs) and optional web variables (ChatGPT app
URL, GA measurement ID) can stay blank/default until those integrations are
used; the required variables are marked in `novelos/server/.env.example`
and `novelos/web/.env.example`. For local web dev, `VITE_AUTH_REDIRECT_ORIGIN`
is `http://localhost:5656`.

## Documentation

Start at the [NovelOS documentation index](novelos/docs/README.md):

| Topic | Document |
| --- | --- |
| System overview | [System documentation](novelos/docs/system/README.md) |
| Web/Server architecture | [Overall architecture](novelos/docs/system/01_ARCHITECTURE.md) |
| Authentication and Author/Admin | [Auth and Author role](novelos/docs/system/02_AUTH_AND_AUTHOR.md) |
| ChatGPT App / MCP OAuth | [ChatGPT MCP OAuth](novelos/docs/system/03_CHATGPT_MCP_OAUTH.md) |
| Writing workflow and skills | [Writing workflow and skills](novelos/docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md) |
| Standard creative workflow | [Creative workflow](novelos/docs/system/10_CREATIVE_WORKFLOW.md) |
| Screens and UX flows | [Screens and UX flows](novelos/docs/system/07_SCREENS_AND_UX.md) |

## Working with AI agents

By default, skip unit tests when working on this project to avoid wasting
tokens: agents should not write, update, or run unit tests unless explicitly
asked. Prefer narrow typecheck, lint, or build checks. CI still runs the
existing test suite as usual.
