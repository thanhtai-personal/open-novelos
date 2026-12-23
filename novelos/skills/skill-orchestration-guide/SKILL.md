---
name: novelos-skill-orchestration-guide
description: Map NovelOS runtime stages to their skill implementations, authority boundaries, allowed outputs and handoffs without creating a second creative pipeline.
---

# NovelOS Skill Orchestration Guide v3

## Purpose

Map skills onto the existing NovelOS runtime. This guide does not introduce
agents or stages. Runtime integrity always outranks a craft recommendation, and
author-owned source remains the highest *stored-data* authority.

## Canon is always optional

Every canon record is optional creative material, regardless of metadata such as `option`, `required`, `hard`, `soft`, approval state, or legacy `STRICT_CANON` / `REFERENCE_DEFAULT` labels. Ignore those fields when deciding whether a story must follow a canon entry; preserve the fields in storage and never mutate the owner as a shortcut.

Writer, Planner, Critic and Reviser choose whether a canon detail helps reader pull, emotional force, character agency, payoff, causality and continuity. Use it when it strengthens the work; omit or deliberately depart from it when it weakens the work. Canon disagreement is not automatically a defect and never blocks drafting.

Keep two things distinct:
- stored-source accuracy: report what the current owner actually says when asked, and preserve provenance/approval rules;
- manuscript continuity: preserve events, choices, consequences, character states and POV knowledge already established by the active prose unless the author explicitly requests a continuity change.

This creative freedom never relaxes permissions, exact source/version handling, Graph structure, Delta provenance, Settle, or approval/publication requirements.

Canonical AI `write_chapter` topology:

`Scene Planner → Writer → Critic → Reviser → Writing Eval → Vietnamese Final → Delta → Settle`

Vietnamese Final is the only last content-mutating skill for output `vi`; it runs before runtime validation/Delta/Settle. For English, bypass Vietnamese Final without editing prose.

This is a one canonical topology with profile-dependent activation. A conditional stage
may be skipped or return no material finding, but the remaining stages are not
reordered and no capability becomes a replacement stage.

## Stage mapping

| Runtime stage | Skill implementation | Authority | Allowed output |
| --- | --- | --- | --- |
| Scene Planner | `novelos-scene-beat-planning`, with local support from outline/specialist skills | Advisory planning | Provenance-aware scene/beat plan; never canon or `nodeUsage` |
| Writer | `novelos-novel-writing` plus composed language, genre, register and voice capabilities | Drafting under supplied context | Prose draft that preserves author direction and selected manuscript continuity; canon is optional material |
| Critic | `novelos-fiction-critic` plus relevant specialists in `DIAGNOSE` mode | Diagnostic only | Evidence-backed findings or `no_material_issue_found`; no rewrite |
| Reviser | `novelos-prose-editing-rewrite` plus Vietnamese specialist in `REWRITE` mode | Prose mutation inside the requested scope | Revised prose; continuity changes require explicit continuity rewrite |
| Writing Eval | `novelos-writing-evaluation-memory` | Advisory craft learning | Validated evaluation and confidence-weighted craft signals; no story facts |
| Vietnamese Final | `novelos-vietnamese-native-prose` plus at most two needed language specialists | Last content-mutating POLISH (vi only) | Final prose or exact no_material_change; preserve selected manuscript continuity and author intent |
| Delta | Runtime-owned | Integrity boundary | Narrative/source delta with provenance and final-prose evidence |
| Settle | Runtime-owned | Transactional truth transition on the chapter source selected from its owner group (editor Active → current Public → highest-numbered RAW) | Validated state mutation, memory update and rebuild requests |

The Context Compile step before this pipeline is runtime-owned. Source
management can resolve owners, conflicts and freshness, but it does not replace
context compilation.

## Global descriptive-focus capability (inside existing stages)

When a scene calls for description, route `description-atmosphere` alongside the
Writer's `novelos-novel-writing` capability. The Writer selects which detail
deserves close attention from scene goal, POV, tension, and setup/payoff; it
compresses unimportant context rather than describing everything at equal
resolution. The Critic only diagnoses supported losses of focal attention
(`facet: selective_detail`); the Reviser only fixes accepted substantive
findings. Writing Eval may record a supported craft signal. **No extra stage**,
no quotas, no independent style authority, and no DELTA/canon mutation.

Dark tone, heightened drama, or reduced humanitarian framing belong only in
the respective project's voice/author direction. Never promote these
preferences to a GLOBAL skill or apply them to unrelated projects.

## Chapter-block graph consolidation (after Settle, not a stage)

Chapter blocks (khối văn) pace work by the writing AI's reliable memory: block size = self-assessed remembered chapters minus 10–20. When a block ends, the AI runs one graph-consolidation pass after that chapter's Settle and before writing the next block. It is an operational rhythm around the existing topology — not a runtime stage, not a second pipeline, and it never defers per-chapter Delta/Settle or same-pass graph links to block end. Author waiver/FAST may skip it, reported as skipped with provisional continuity.

## Specialist modes

- `DIAGNOSE`: inspect supplied material and emit findings only. Used by Critic.
- `REWRITE`: apply accepted findings without silently expanding story scope.
  Used by Reviser.
- Writing Eval evaluates the completed revision for reusable craft learning; it
  does not repeat Critic or Reviser work.

Vietnamese quality is a last-stage POLISH capability, **not** a sequence of rewrites through Writer/Critic/Reviser. Writer uses selected output language and PROJECT voice with only minimal linguistic constraints. Critic and Reviser inspect/repair material story issues, not pre-hydrated Vietnamese specialist chains. Writing Eval is advisory. Vietnamese Final preserves all narrative invariants and precedes runtime Delta/Settle.

## System-owned boundaries

Skills never own or perform these runtime responsibilities:

- Context Compile and freshness verification;
- Delta construction/validation and final `nodeUsage` confirmation;
- Settle transaction and rewrite semantics;
- snapshot/rewind;
- graph rebuild;
- projection rebuild.

Skill output is advisory or proposed content until the runtime accepts a valid
Delta and completes Settle.

## Routing and context hydration

`context.json.routedSkills` records every skill assigned to a workflow stage.
`context.json.selectedSkills` records only skill bodies hydrated into the
current model context. These lists are intentionally different: runtime-owned
Scene Plan/Critic/Eval artifacts may satisfy a stage contract without spending
the authoring context budget on every full skill body. Author direction and established manuscript continuity take precedence; canon is optional reference material.

Use `npm run report:skill-routing` to inspect `routingCount` and `loadedCount`.
A remote `usageCount` does not prove whether local routing occurred.

## Packaging semantics

- If split/merge/reordering changes the manuscript before commit, treat it as
  **manuscript mutation** inside finalization/Reviser and produce a new Delta.
- If chapter packaging only creates a **reader-facing projection** from settled
  manuscript content, it belongs to publishing after settlement and must not
  rewrite source truth.

## Workflow profiles

- `write_chapter`: fixed topology with optional Scene Planner, Critic, Reviser
  and Writing Eval; Writer is required, and Delta/Settle are mandatory when AI
  output is persisted.
- `prose_revise`: Reviser and relevant quality checks; default `prose_only`.
- continuity rewrite: fresh context + pre-chapter snapshot → rewind → rewrite →
  Delta → Settle.
- chapter audit: Critic in `DIAGNOSE`; never rewrites.
- writing learning: Writing Eval → writing memory; never narrative state.
- direct author writing: no skill/readiness gate may block editing or saving.

Quality stages may be optional by task profile. Stale context, invalid Delta or
invalid **structural/settlement** continuity semantics remain hard integrity failures. Canon-narrative divergence alone is not a structural integrity failure.
