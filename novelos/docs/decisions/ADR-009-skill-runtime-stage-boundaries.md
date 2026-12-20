# ADR-009: Skill ↔ runtime-stage boundaries

## Status

Accepted

## Date

2026-09-19

## Context

NovelOS has one runtime pipeline for AI prose:

`Scene Planner → Writer → Critic → Reviser → Writing Eval → Delta → Settle`.

The system also has reusable craft skills for planning, drafting, Vietnamese
quality, prose editing and evaluation. Earlier orchestration wording described
some capabilities as sequential stages of their own. That made Vietnamese
quality and prose editing look like a second pipeline and left ownership of
Context Compile, Delta, Settle and packaging ambiguous.

## Decision

Adopt `novelos-skill-orchestration-guide` v3 as the mapping contract. Each
runtime stage may use one or more skills, but a skill never creates a runtime
stage merely by being retrieved.

The pipeline above is a fixed topology with profile-dependent activation.
Scene Planner, Critic, Reviser and Writing Eval can be conditional. Skipping a
conditional slot, or recording a zero-finding result, does not reorder the
remaining stages and does not create a second path. Writer is required;
Delta/Settle are required whenever AI output is persisted.

Critic uses specialists in `DIAGNOSE` mode and cannot rewrite. Reviser uses
specialists in `REWRITE` mode and cannot silently change settled continuity.
Writing Eval records validated, confidence-weighted craft signals and does not
mutate narrative state.

Source management, exploration and outline work are preflight capabilities,
not runtime stages. Vietnamese language, genre, register and voice capabilities
are composed inside Writer, Critic and Reviser. Writing Eval observes the final
result; it does not run a separate Vietnamese pass.

Context Compile, Delta, Settle, snapshot/rewind, graph rebuild and projection
rebuild remain runtime-owned. Skill output becomes runtime truth only through a
fresh, valid Delta and successful settlement.

Packaging is classified by effect: manuscript mutation occurs before Delta and
settlement; reader-facing projection occurs in publishing after settlement.

Runtime telemetry distinguishes stage routing from context hydration.
`routedSkills` records the complete workflow assignment while `selectedSkills`
records bodies actually loaded into the finite context budget. Runtime-owned
artifacts can fulfill Scene Planner, Critic and Writing Eval contracts without
displacing higher-authority canon/outline/character evidence.

## Alternatives considered

### Make every quality capability an agent stage

Rejected because it duplicates responsibility, makes handoff authority unclear
and encourages a second pipeline alongside the runtime.

### Let prose editing diagnose and rewrite in one pass

Rejected because the editor can then silently legitimize its own output and a
zero-finding Critic result becomes impossible to distinguish from skipped
review.

### Implement Delta and Settle as skills

Rejected because freshness, transactions, rewind and rebuilds are integrity
responsibilities that must remain deterministic runtime behavior.

## Consequences

- Skill catalog growth does not change pipeline topology.
- Critic and Reviser outputs remain independently auditable.
- Vietnamese quality can participate in diagnosis and revision without gaining
  canon authority.
- Writing Eval failures remain non-blocking workflow warnings.
- Routing telemetry exposes `routingCount` separately from `loadedCount` and
  persisted usage; `usageCount = 0` alone cannot prove a skill was never routed.
