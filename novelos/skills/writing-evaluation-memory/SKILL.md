---
name: novelos-writing-evaluation-memory
description: Evaluate completed fiction for reusable craft patterns and record confidence-weighted writing-memory signals without changing narrative state or canon.
---

# NovelOS Writing Evaluation / Memory

## Role

Evaluate a revised chapter for long-term craft learning. This is distinct from
Critic (the chapter diagnosis) and Reviser (the prose change). It does not edit
prose, assert story facts, or mutate canon/narrative state.

## Input contract

Evaluate the completed prose revision together with the project writing
profile/voice requirements, relevant Critic findings, task writing facets and
freshness metadata. Missing optional specialist findings are not permission to
invent a problem.

## Output contract

Write zero or more `craftSignals`. Every signal needs:

- `facet` and a concrete `observation`;
- `trend`: `emerging`, `recurring`, `improving`, or `stable`;
- `confidence` from 0 to 1;
- `chapterRefs` and evidence spans where available.

Examples of facets include dialogue differentiation, sentence-template
repetition, exposition control, combat legibility, Hán-Việt overuse, or a
confirmed author preference. Do not infer an absolute “always/never” rule from
a small sample.

## Retrieval and authority

Signals are advisory memory retrieved by writing facet/task profile. They are
below project voice and source rules, and never become canon through repetition.
Record accepted/rejected preferences only when the workflow supplies evidence
of that disposition.

## Memory write rules

- Validate every evaluation dimension as `pass`, `warn` or `fail`.
- Persist only signals with a facet, concrete observation, supported trend,
  confidence from 0 to 1 and at least one chapter reference.
- Keep evidence locators when present; never convert an observation into a
  canon fact, hook or narrative-state patch.
- Invalid evaluation output produces a workflow warning and is not written to
  memory; it must not block authoring or settlement.

## Quality trade-off evaluation (not a PASS optimizer)

Writing Eval is retrospective, not a command to Reviser. Assess independently whether the final selected prose serves the scene's purpose, PROJECT voice, causal integrity, reader tension, character agency and purposeful descriptive focus. Do **not** convert one Critic boolean or bug count into every dimension's status.

Preserve these possible reporting outcomes:
- `READY`: no substantive unresolved finding.
- `READY_WITH_TRADEOFFS`: non-blocking, evidence-backed artistic drawbacks intentionally retained for larger storytelling gains; each decision records the finding, verbatim final-prose excerpt, benefit/rationale and reader cost.
- `NEEDS_REVIEW`: a material flaw remains or the case for accepting a drawback is not yet supported.
- `INTEGRITY_BLOCKED`: an evidenced major/critical contradiction with authoritative story state must be resolved before claiming readiness.

These are **quality assessments**, not permissions to publish or settle. An unsatisfactory version can remain RAW for the author to inspect. A nonzero bug list is not itself failure. Rejected candidates may be kept for comparison but are not real V(n+1) revisions. Do not label unexecuted or self-reported checks as independently verified. Learn from rejected rewrites and accepted trade-offs only where the decision and evidence are actually available; no new global preference is inferred from one example.

## Exclusions

Do not create facts, hooks, `nodeUsage`, state patches, canon changes, or a
mandatory approval gate. No useful durable pattern is also a valid outcome.
