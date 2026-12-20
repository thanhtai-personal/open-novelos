# ADR-006: Project-owned GPT skill management

## Status

Accepted

## Date

2026-09-10

## Context

NovelOS already exposes story skills to project-scoped GPT credentials, but the
credentials were read-only and skill retrieval treated every `SKILL.md` body as
an ordinary source document. Authors also need local and cloud workspaces to
agree on project-owned skill bundles, while system skills in `novelos/skills/`
must remain repository-reviewed global craft.

## Decision

Add an explicit, default-off `allow_project_skill_write` capability to each GPT
credential. A permitted credential can mutate only skills whose `project_id`
matches that credential. The API accepts a logical bundle—kebab-case name,
description, instruction Markdown, and bounded `skill.index.json`-compatible
metadata—and derives `skills/<slug>/SKILL.md`; callers never provide scope or an
arbitrary filesystem destination.

Project skill updates are append-only versions. A narrow database function
serializes each project/slug, verifies the expected version, inserts the next
version, and atomically changes the previous `ACTIVE` row to `DEPRECATED`.
Archive preserves history and usage references. Every GPT and admin mutation is
audited without tokens or full instruction bodies.

Workspace sync represents `SKILL.md` plus `skill.index.json` as one logical
`SKILL` record with one stable sync identity. Only
`skills/<slug>/SKILL.md` is a valid local project destination; system virtual
paths are rejected.

Skill discovery is metadata-first. Server list/search queries omit instruction
bodies, and the local engine projects metadata into
`.novelos/indexes/skill-catalog.json`. Task profiles rank that catalog, cap the
number of chosen skills, and hydrate only selected entrypoints. Retrieval trace
records scope, version, source hash, score, and reasons.

Admin approval means “approved for repository review.” It can prepare a
promotion package and surface a system-slug collision, but it never writes to
`novelos/skills/**`. A global skill becomes active only after a reviewed repo
change passes the skill audit and parity gates.

## Alternatives considered

### Let any project GPT write skills

Rejected because existing credentials would silently gain mutation authority
and an admin-owned credential could escape its project boundary.

### Accept caller-supplied skill paths

Rejected because path validation would become an authorization boundary and
could expose project traversal or system-skill mutation.

### Update skill rows and local files in place

Rejected because partial writes would lose history, break optimistic
concurrency, and make sync conflicts difficult to reconcile.

### Promote directly from the admin API

Rejected because database approval cannot replace Git review, repository audit,
or source synchronization for globally reusable craft.

### Keep full skill bodies in broad indexes

Rejected because candidate discovery needs only compact metadata and loading all
bodies consumes I/O and context before routing has selected a skill.

## Consequences

- Existing GPT credentials remain read-only until reissued with explicit opt-in.
- Project skills gain version, provenance, promotion, and sync metadata.
- Local project bundles require a sidecar; named legacy adapters retain a
  fallback during migration.
- Normal task preparation has configurable skill-body limits and a debuggable
  selection trace.
- Promotion remains a two-stage workflow: database decision, then audited repo
  integration.
