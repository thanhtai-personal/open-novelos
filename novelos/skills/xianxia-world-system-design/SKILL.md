---
name: novelos-xianxia-world-system-design
description: Advisory design and pressure testing of xianxia cultivation rules, costs, counters, sect institutions and resource ecology from the current approved source, before proposing canon changes.
---

# Xianxia World System Design

## Purpose and trigger

Use for an explicit request to **design, extend or review** the mechanics of a xianxia world: stages of cultivation, breakthroughs, paths, techniques, artifacts, sect inheritance, economics, cosmology or limits of the Dao. In an outline task, this is a focused **preflight craft advisor** of `novelos-outline-engineering`. In Writer/Critic, use only as reference to *existing* approved rules, never invent missing rules to make prose work.

Do not trigger merely because a story is xianxia or because a fight mentions a realm. Routine prose expression belongs to `genre-xianxia-vi`; story direction belongs to `living-outline-generation`; plotting belongs to `outline-engineering`; settled continuity is owned by runtime.

## Inputs and authority

Use **the same bounded Context Package** prepared by NovelOS. Read relevant CURRENT/APPROVED source owner IDs, known rules, existing outline, capability/knowledge limits, prior power precedents and author request. Keep the categories separate:

1. `LOCKED`: already approved, may only be changed by explicit authorized source revision.
2. `DERIVED`: interpretation with evidence, never silently promoted to canon.
3. `CANDIDATE`: an optional new rule, explicitly `NON_CANON`.
4. `UNKNOWN`: requires evidence or author decision, **not** a blank to fill with invented certainty.

Order: author direction > project canon/source owners > project writing profile and glossary > NovelOS craft > external references. External sources do not introduce new canon or named entities.

## Design procedure

1. Identify the **story problem** before building a system. State which choice, conflict, danger or spectacle the rule makes possible; reject rule additions that only increase glossary size.
2. Search/reuse existing rule/owner first. For a real gap, draft a candidate with proposed owner target; never assign a fabricated approved owner/node ID.
3. Describe each candidate realm through **changed perception, physical capacity, rule-access rights, new actions, failure modes and social consequences**, rather than a raw power multiplier.
4. For important abilities or artifacts, state activation condition, medium, scope, consumption/cost, preparation, counterplay, recovery and irrevocable damage where relevant. Do not impose one universal cooldown model.
5. For sects and traditions, account for teachers, secrecy, transmission rights, material supply, social hierarchy, inherited exceptions and obligations. A world is not a balanced software permissions matrix.
6. Run the pressure tests in [rule-pressure-tests.md](references/rule-pressure-tests.md). Prefer canon-compatible explanations; if a contradiction is material, return `NEEDS_AUTHOR_DECISION`, not a retroactive rule.
7. Produce a small, story-facing explanation plus optional backstage rule sidecar. A rule that is valid does not deserve a technical lecture in prose.

## Advisory output

Return a `world-system-design-proposal` with:
- `status: NON_CANON`, `taskScope`, `knowledgeVersion` and existing owner/source evidence (when provided);
- `reuseOrPropose` per item; target owner reference **only when verified**;
- `rules[]`: short reader-visible effect; proposed mechanics/limit/cost/counter/known exceptions; impact on choices, factions and prior chapters;
- `pressureTests[]`: scenario, locked assumptions, expected outcome, evidence, uncertainty;
- `conflicts[]`, `openAuthorDecisions[]`, and an optional minimal source-owner patch **proposal**.

If no new rule is needed, return `NO_CHANGE`. Do not output direct Graph inserts, `nodeUsage`, settled narrative facts, a canon patch claiming approval, or an approval action.

## Runtime boundary (ADR-009/010)

This skill does **not** create a Worldbuilding stage. An outline/design consultation precedes drafting; during `write_chapter`, it can only support an existing Writer or Critic slot. Context Compile, Delta, Settle, graph reconciliation and approval remain exclusively runtime/author owned. `canModifyProse=false`, `canModifyCanon=false`, `canCommitState=false`.

## Provenance

First-party NovelOS rules written from domain reasoning. External repository concepts were reviewed as research-only pointers; see `docs/writing-intelligence/XIANXIA_SKILL_PROVENANCE.md`. No third-party skill text, proprietary names, examples or fictional setting is imported.
