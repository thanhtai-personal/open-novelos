# Plan 01 — Task 05: World Timeline / Character Projection / Foreshadow E2E

Scope: `novelos/server/src/modules/story-workflow/story-world-state.service.spec.ts`, its projection/provisional suites, and read-only Graph audit in PR #381.

## Verified lifecycle (stateful service integration with mocked database boundary)

1. A chapter saved as RAW produces `PROVISIONAL_CHAPTER_STATE_TIMELINE` only; no `CHAPTER_STATE_TIMELINE` is written.
2. A successor EDIT version is re-projected with its own version ID, evidence and source hash; it never mutates public history.
3. An author-selected PUBLIC version can be settled with source-linked character projections and world-state checkpoint. Only that selected version contributes to `CHAPTER_STATE_TIMELINE`.
4. Chapter N+1 may read previous PUBLIC settlement and replay its RAW world delta in memory as **provisional**. No future chapter is treated as history.
5. Replacing the ACTIVE PUBLIC of chapter N invalidates downstream known character state and makes an earlier checkpoint stale. Reading convergence does **not** write to Cloud.
6. Authorized replay settles corrected chapter N, leaving N+1 checkpoint `stale`, then settles N+1 in sequence. Character state is reconciled from the selected latest prose instead of silently preserving an invalid downstream projection.
7. Graph snapshot with an older knowledge version reports `GRAPH_STALE`, `complete:false` (never PASS).

## Foreshadow evidence safeguard

`worldDelta.threads` may describe an intended closure or AI guess. A terminal status (`resolved`, `paid`, `paid_off`, `closed`, `settled`) now requires a verbatim payoff quote from the **selected chapter prose**; evidence with explicit chapter version must match that version. With no matching quote, derived Timeline/thread history uses `status: unverified`, records `claimedStatus`, `evidenceStatus: MISSING_PROSE_EVIDENCE`, and leaves the underlying prose/worldDelta unchanged. Ordinary open threads remain unchanged. A new selected PUBLIC prose version may establish payoff after evidence is supplied. A changed thread claim is rechecked even when the selected prose hash is unchanged.

## Regressions / evidence

CI isolated `Test World Timeline source, revisions and foreshadow end-to-end` runs:
- `story-world-state.service.spec.ts`
- `story-world-state-projection.util.spec.ts`
- `provisional-chapter-world-state.spec.ts`

The full `Graph audit isolated verification` job separately runs Graph source-to-projection tests, and the database migration job checks server schema. A failure to build Nest due to unrelated pre-existing auth symbols, or Cloud SPA routing tests failing on `main`, is **not** an E2E PASS. Likewise a mocked DB boundary is **not** evidence that production Cloud DB, Author Hub UI or actual Graph rebuild have been exercised live.

## Safety boundaries

- No production story content, canon, author review, PUBLIC selection or checkpoint was mutated by these tests.
- No migration, Cloud skill or API edge type was invented.
- No Story Graph status may become PASS merely due to successful World State settlement.
- Rebuild permissions/idempotency and full live Graph authority reconciliation remain separately scoped G0.3/G0.4 work.
