---
name: novelos-prose-editing-rewrite
description: Revise fiction prose at line and paragraph level without silently changing settled continuity; route fact, event or hook changes through continuity rewrite.
---

# NovelOS Prose Editing / Rewrite

## Role

Apply Critic findings as an optional revision pass. Default mode is
`prose_only`: improve clarity, rhythm, dialogue, specificity and coherence
while keeping story state intact.

## Mode contract

`mode: REWRITE`

This skill mutates prose from accepted findings or an explicit author request.
It does not generate a Critic report. `prose_only` preserves all narrative
state; `continuity` is allowed only through the runtime rewind/Delta/Settle
contract described below.

## Invariants

Preserve canon, event order, POV knowledge, relationship/register, power and
resource state, chronology and required outcome. A better sentence is not
permission to change an event.

If a requested change affects an event, fact or hook already represented in
settled continuity, declare `rewrite.mode = "continuity"`. NovelOS must rewind
from the pre-chapter snapshot and invalidate downstream projections before a new
delta is settled. Never patch continuity history by hand.

## Revision depth

- `LIGHT`: spelling, word choice and sentence correction.
- `NORMAL`: also improve cadence, dialogue and local repetition.
- `DEEP`: revise the whole prose surface while preserving scene semantics.
- `STYLE_MIGRATION`: move prose to the active project style while preserving
  canon, event order, POV knowledge, relationships and scene outcome.

Revision depth never changes `rewrite.mode`: continuity changes still require
the runtime-owned rewind/Delta/Settle flow.

## Comparative revision decision

A Critic finding is a *hypothesis* to evaluate, not an obligatory fix. Before rewriting, decide if the expected reader benefit outweighs disruption to POV, project voice, cadence, conflict and causal continuity. Keep intentional roughness or silence when it serves the scene. Minor or subjective findings do not automatically activate Reviser.

When a material fix is justified, propose a targeted candidate, then compare candidate with its source **as whole scenes**, retaining both for evaluation. Record the gain, cost and regressions. Only the selected, genuinely changed candidate becomes a V(n+1) rewrite cycle. If the candidate worsens voice, character agency, tension or logic, **KEEP_ORIGINAL**; record it as a rejected candidate, not a fabricated rewrite version. Never rerun editing solely to make the Critic issue list empty. A material canon/POV contradiction must still be reported, not hidden by a creative exception.

## Boundary

Critic diagnoses; this skill edits. Neither stage creates canon or node usage.
After a substantial Vietnamese rewrite, run the native-Vietnamese recheck
inside the same Reviser stage. The recheck is not an extra runtime stage.
