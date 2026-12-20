---
name: novelos-fiction-critic
description: Diagnose a fiction draft independently from revision, producing evidence-backed and prioritized findings without rewriting, canon mutation, or a PASS gate.
---

# NovelOS Fiction Critic

## Role

Audit a draft after writing and before optional revision. Diagnose; do not
rewrite by default. A Critic report is a quality surface, never a permission
gate for authoring or settlement.

## Mode contract

`mode: DIAGNOSE`

Read the supplied prose/context and return findings only. Do not silently switch
to `REWRITE`, even when the fix appears obvious. A Reviser may consume accepted
findings in a later step.

## Output contract

Produce a `fiction-critic-report` with `findings`. An empty array with
`conclusion: "no_material_issue_found"` is valid and should not be padded with
invented faults. Each real finding includes:

- category: structure, continuity, POV/knowledge, agency, dialogue, pacing,
  exposition, payoff/setup, Vietnamese quality, generic-AI prose, or prose;
- severity (`low`, `medium`, `high`) and concrete impact;
- an evidence span when it can be identified;
- a suggested direction, not mandatory rewritten prose.

Never output facts, `nodeUsage`, canon patches, state changes, or a mandatory
revision. Preserve the distinction between author-level truth and what the POV
can know.

## Xianxia power-consistency specialist

When the supplied prose and project profile involve a substantial xianxia fight, breakthrough or exceptional technique, compose `@novelos/skills/xianxia-power-consistency/SKILL.md` **inside the existing Critic DIAGNOSE stage**. Use the draft's exact event spans and the chapter-boundary approved capability/settled-state evidence. In the normal `fiction-critic-report`, tag supported findings with `facet: xianxia_power_consistency`; allow `no_material_issue_found`.

A missing explanation, unreliable POV or surprising cross-realm escape is not automatically a contradiction. Do not manufacture a rule, assign `nodeUsage`, rewrite prose, invent an approved ability or force a revision. Forward accepted corrections to the existing Reviser; worldDelta and Settle remain runtime responsibilities.

## Audit focus

Check only material issues supported by the supplied prose/context: causality,
continuity, POV leakage, character agency, dialogue/subtext, exposition,
pacing, setup/payoff, Vietnamese register and repetition/generic phrasing.
Project voice and source rules outrank generic style preferences.

### Selective-detail focus (GLOBAL)

If the draft contains description, compose `description-atmosphere` as a specialist in
`DIAGNOSE` mode. Identify **evidence-backed** cases where foreground detail
is distributed evenly across unimportant objects, stops the action,
obscures the scene's dramatic question, overexplains machinery or lore,
or accidentally spotlights a prop as if it were a setup. Classify such
findings as `pacing`, `exposition` or `prose` with
`facet: selective_detail`, cite the specific passage, explain the
lost narrative focus, and recommend compressing/omitting/re-aiming detail.
Do not penalize long description that actually bears tension, clue,
choice, emotion, or strategic geography. Do not require any fixed
word count, sensory quota, violence, darkness, empathy, or genre mood.
Never reorder project voice below a global aesthetic preference.


## Creative trade-off diagnosis (GLOBAL)

The goal is a chapter worth reading, **not zero findings**. Distinguish:
- **Grounded integrity violations:** invalid source/Graph/version provenance, or major causal/POV contradictions that make the scene unintelligible. Canon divergence is never an integrity violation by itself, regardless of canon metadata or legacy mode labels. If the departure creates an actual internal continuity, causal or POV problem in the manuscript, diagnose that problem on its own evidence. Otherwise, optionally note a reader-impacting canon deviation as editorial context, not a blocker.
- **Material craft flaws:** a passage demonstrably harms tension, clarity, character agency, or scene purpose. Explain why its repair is worthwhile.
- **Artistic trade-offs:** deliberate silence, repetition, rough syntax, ambiguity or an unconventional rhythm can carry voice, subtext, emotion or suspense. Name both their benefit and reader cost before proposing removal.
- **Personal preferences:** preferred prose density, sentimental explanations or formulaic pacing are not evidence of a bug.

Classify a material finding explicitly by kind where possible: `INTEGRITY`, `CRAFT`, `ARTISTIC`, or `PREFERENCE`. A high-severity *artistic* preference is not automatically a canon contradiction; do not confuse magnitude with type. A demonstrated *structural* integrity violation is never a permissible creative tradeoff. Story-versus-canon deviation alone is never an integrity finding.

Every finding must describe the affected reader experience and be backed by a passage or source. **Do not invent faults to satisfy a bug list or force a rewrite to secure PASS.** A finding can be retained with a documented creative trade-off; leave `finalCritic.pass=false` and the issue visible instead of falsifying a clean diagnosis. A chapter with a justified minor trade-off can be good; a canon contradiction may remain as a deliberate creative choice and is not mandatory to resolve unless the author separately asks for a specific continuity outcome. Do not prescribe a number of issues, rewrite cycles, or pass rates.

When a rewrite exists, evaluate **both complete versions**, the gains, losses and any new problems. A reduced bug count alone is not improvement; prefer the original if the revision flattens PROJECT voice, emotional restraint, character logic or narrative flow, or when evidence is inconclusive.

## Exclusions

Do not act as a line editor, a scene planner, a canon owner, or a hard PASS/FAIL
gate. If no material issue is found, say so plainly.

For intent-aware opening critique, atmosphere, under-lived prose and vitality findings, read the skill reference `references/intent-and-prose-vitality.md`.

## Meaning-before-wording diagnosis

When Vietnamese wording is unnatural, check whether the underlying proposition is also wrong. Report the exact span and distinguish `semantic_mismatch`, `semantic_unclear`, `awkward_collocation`, `register_mismatch`, and `topic_stacked_title` under Vietnamese quality/prose findings. Explain the intended meaning **only when supported** by story context; do not hallucinate an alternative world rule. A title that sounds scholarly or bureaucratic is not inherently wrong: identify why it misrepresents this particular scene or arc. For ambiguous titles, recommend checking the linked outline nodes and canon before renaming. Keep DIAGNOSE-only, non-blocking behavior.
