---
name: novelos-xianxia-power-consistency
description: Evidence-based DIAGNOSE specialist for cultivation power, resources, injuries, artifacts, distance and fight outcomes in xianxia chapter drafts and outline reviews.
---

# Xianxia Power Consistency

## Role

A narrowly scoped **diagnostic specialist** of the existing `novelos-fiction-critic` stage. Use when a xianxia scene/outline contains battle, breakthrough, power comparison, major technique or resource-dependent outcome. In outline work, comments remain non-canon editorial notes. It does **not** replace the main Critic or independently rewrite prose.

## Inputs

Read one fresh NovelOS Context Package, the relevant APPROVED rules/character capability owners, the prior chapter selected as editor Active → current Public → highest-numbered RAW, its matching world state when available, prior event evidence and **the actual prose under review**. If an input is missing, label it `UNKNOWN` and mark the continuity provisional. A plan/outline cannot prove that an event happened; RAW text cannot by itself update the settled world. Do not use future-chapter state to justify the past.

## Procedure

1. Extract only power-relevant event claims from supplied prose: actor, source/POV, chapter/scene evidence locator, location/time, realm, available techniques, materials/artifacts, active effects, wounds, knowledge, objective, outcome.
2. Resolve each claim against explicit approved source or settled state **at that chapter boundary**; cite the exact source reference/version where supplied.
3. Check for power inflation or unexplained suppression; sudden new abilities; impossible use of damaged/spent artifacts; instantaneous recovery; resource duplication; contradictory locations; knowledge leakage; environmental restrictions; failure to use obvious abilities **only when their use was genuinely available**.
4. For above-realm outcomes, review established counter, information, preparation, opponent limitation, terrain, third-party action and meaningful cost. These are explanatory avenues, **not** a rigid points/quota system.
5. Treat every canon entry as optional regardless of option/required/hard/soft metadata or legacy mode labels. A `CANON_DEVIATION` is not a power-consistency defect by itself. Diagnose only actual internal capability, causality, resource, POV or continuity problems supported by the current manuscript. A surprising outcome is not automatically invalid. Scan for false positives: unreliable narrator, intentional concealment, non-lethal victory condition, offscreen elapsed time already implied, POV unable to see a technique.
6. Report *only* material supported findings and minimal safe clarification directions. If insufficient evidence, use `NEEDS_REVIEW` rather than inventing new rules.

Use [evidence-matrix.md](references/evidence-matrix.md) for classification and cases.

## Output contract

In Critic `mode: DIAGNOSE`, contribute findings to the normal `fiction-critic-report`; do not create a second pass or a new mandatory gate. Each finding includes:

- `category: continuity` or `structure` and `facet: xianxia_power_consistency`;
- `severity` (`low | medium | high`), `code`, `impact`;
- precise scene/prose evidence and approved owner/previous-state evidence when available;
- `confidence: confirmed | probable | needs_review`;
- `diagnosis` and `suggestedDirection` (never a prose rewrite or canon mutation).

An empty finding set is valid (`no_material_issue_found`). An external outline diagnosis may use the same fields but remains advisory.

## Strict boundaries

Never: make a new cultivation rule to justify a draft, invent missing skill activation, set `nodeUsage`, infer worldDelta from the outline, settle chapter/world state, rewrite a previous author-selected PUBLIC or EDIT source, mutate canon, attach Graph edges or auto-approve a proposal. Existing Reviser alone may rewrite *accepted* findings and must preserve the selected source meaning or request an explicit continuity rewrite. A RAW delta remains provisional; reconcile settled projections against the author-selected ACTIVE PUBLIC.

This specialist uses `DIAGNOSE` only: `canModifyProse=false`, `canModifyCanon=false`, `canCommitState=false` (ADR-009/010).

## Provenance

First-party NovelOS diagnostic contract. Research pointers and license decisions: `docs/writing-intelligence/XIANXIA_SKILL_PROVENANCE.md`. No upstream text or creative examples were copied.
