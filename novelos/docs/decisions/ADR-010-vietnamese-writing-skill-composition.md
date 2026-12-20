# ADR-010: Vietnamese final capability on the canonical creative runtime

- Status: Accepted
- Date: 2026-09-19

## Context

NovelOS needs a Vietnamese language core, small prose capabilities and
genre-specific lexicon packs without creating a second writing pipeline. The
current skill loader catalogs one discoverable bundle per
`@novelos/skills/<slug>/SKILL.md`; runtime hydration and telemetry also use that
stable source reference.

The upgrade blueprint proposes conceptual `language/`, `genre/` and `craft/`
groups. Implementing those as additional physical nesting would make existing
runtime entrypoint detection and historical source references inconsistent.

## Decision

1. Keep every discoverable bundle flat under `novelos/skills/<slug>/`.
   Names encode the conceptual group: `novelos-*` for Vietnamese language
   capabilities, `genre-*-vi` for genre packs, and focused craft names such as
   `action-combat`.
2. Every genre bundle contains `SKILL.md`, `skill.index.json`, the nine pack
   data files, A/B examples, benchmark tests and a machine-readable `pack.json`.
3. Catalog schema 1.2 carries language, genre, compatibility, dependency,
   conflict and runtime-stage metadata. Runtime always forces
   `canModifyCanon=false` and `canCommitState=false`; a sidecar cannot delegate
   those authorities.
4. `story-runtime` remains the only workflow owner. Its canonical topology is
   `Scene Planner → Writer → Critic → Reviser → Writing Eval → Vietnamese Final → Delta → Settle`,
   with profile-dependent activation as defined by
   [ADR-009](ADR-009-skill-runtime-stage-boundaries.md). It composes Vietnamese
   capabilities inside Writer, Critic and Reviser, hydrates at most the
   configured body budget, records the full route for telemetry, and supplies
   one Context Package.
5. Project Writing Profile supplies primary/secondary genre, style and register.
   Scene Plan supplies `registerHint`. Project glossary and canon outrank every
   generic capability.
6. Genre packs are generated from reviewed source data by
   `scripts/skills/generate-vietnamese-writing-skills.mjs`. Generated files are
   committed so indexing, offline use and review never depend on generation at
   runtime.

## Consequences

- Existing source references, catalog sync and usage telemetry remain stable.
- Adding a genre requires source data, contract files and benchmark cases, not
  another runtime or settlement path.
- Admin can filter and inspect composition metadata without new database
  columns because versioned `retrieval_json.indexing` remains the metadata
  carrier.
- A future nested directory migration requires an explicit catalog/source-ref
  migration; it is not implicit in this feature.


## Amendment (2026-10-19) — Plan 02

Former Writer/Critic/Reviser Vietnamese specialist composition is superseded. Route specialists only at Vietnamese Final POLISH, after Writing Eval and before runtime validation/Delta/Settle. Metadata must declare VIETNAMESE_FINAL; the Model/engine/Web/Cloud contracts and parity checks must agree. Output English bypasses this stage. Native Vietnamese drafting remains Writer's language choice, not a stage-wide rewrite bundle. No Cloud sync is performed here.
