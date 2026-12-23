# Adaptive resolution and chapter span

Read when choosing the semantic level L1–L7, deciding chapterization readiness or checking chapter span.

## Adaptive resolution

Use semantic resolution `1..N`, where `N <= 7`, but **do not treat N as a fixed depth chosen by NovelOS or committed before retrieval**.

- L1 is the broadest story direction.
- Each Lk refines L(k-1); the number does not encode graph nesting depth.
- A level number is relative resolution within the selected story scope, not a fixed label such as phase, arc, sequence, or chapter. L2 may contain many short nodes that divide and enrich an L1 direction. Do not call them "really L1" merely because they are concise or name broad movements.
- Before proposing L(k+1), compare each child against its exact approved parent: identify which portion it decomposes and what new value it adds — for example a new situation, relationship, pressure, choice, consequence, or understanding the parent does not already contain. A child that only copies or re-slices part of the parent's content — even accurately — is not a refinement: flag it for author review and propose a distinct causal movement, or merge it back into the parent. This is an editorial judgment, never a server word-count or node-count gate.
- AI must create each semantic level as a distinct outline node. Changing `resolutionLevel` on an existing outline owner is forbidden.
- AI may create L(k) only from the current **APPROVED** L(k-1) node. A pending, stale, rejected, superseded, or merely generated parent is never a valid refinement source.
- NovelOS supplies live canon, graph evidence, owner freshness, lineage, and objective guards. **AI owns the semantic-depth decision.**
- During discovery, gather the required evidence first. After L(n) is completed, refresh the live branch + canon/context and let AI decide one of two outcomes: the branch is chapter-ready, or it genuinely needs L(n+1). Never create L(n+1) merely because an earlier estimate expected it.
- `contentJson.plannedResolutionDepth`, when present, is an **AI forecast, not a quota or server decision**. AI may revise that forecast after finishing a level when newly retrieved evidence changes the required depth.
- For L1-L6, AI must make the semantic sufficiency judgment and persist it in `contentJson.outlineSufficiency`. Judge meaning, causality, motivation, pacing, state change, and chapter-packaging readiness; never use keyword-presence rules as a proxy.
- Server checks remain objective guards only (for example stale/current authority, verified owners, exact lineage, and explicit route selection requirements); they do not decide whether the story needs another semantic level.
- L7 is the hard semantic-depth ceiling. Never request L8 or another semantic refinement pass. If objective guards are clear, hand the branch to Chapter Map even when the AI assessment still sees packaging work; perform remaining split/merge/causal packaging while constructing the chapter list.

Keep each level at its semantic scope. L1 must not pre-decide chapter numbers, scene order, exact missions, routes, combat choreography, or other micro-execution. Each deeper level must narrow the spatial scope and narrow the number of chapters the node can produce, so that by the chapter node the context that must be read to load canon is small. The parent's canon is divided among its children, and each child adds new canon — or canon found from outside sources — to complete it further, until a coherent chapter list can be produced. Never lock a decomposition axis: the split may follow place, people, events, or any other axis the material needs.

### Incremental delivery from L3

From L3 onward, default to a Scrum-style depth-first batch instead of finishing every sibling at one level before going deeper.

- Preserve the story order of siblings and take only the first **1–2 unresolved nodes** for the current batch.
- Refine those nodes through L4..LN as far as their own causal material requires. Do not create filler levels just to reach N.
- Re-evaluate outline sufficiency for the active branch after each refinement. As soon as that branch is `readyForChapterMap=true`, materialize its chapter list before returning to later L3 siblings.
- The remaining siblings stay as backlog for the next batch. Partial deeper coverage is valid; do not require complete same-level coverage as a prerequisite for deeper refinement.
- Keep exact `refinesFrom` lineage and sibling order so later batches can continue without reinterpreting earlier branches.
- If a deeper pass invalidates an upstream assumption, fix the affected parent/descendants and mark dependent provisional artifacts stale; do not force the old batch through chapterization.

This delivery strategy changes **traversal order only**. It does not change review or promotion authority. After proposing a level, AI must stop at that level until it becomes APPROVED. If the author granted conversation-scoped approval permission, AI may invoke that permission to approve the proposal and then continue; the permission does not waive validation, current-parent, distinct-node, or level-order rules. Without that explicit grant, wait for the author. Never use a pending proposal as the parent of the next level.

## Line-span diagnostic (fail-closed warning, not a validity gate)

Assess whether each ARC_OUTLINE node represents a meaningful causal milestone, typically able to guide multiple chapters. For ARC_OUTLINE at resolutionLevel 2+, `contentJson.lineSpanEvidence[]` is required: each node needs at least two distinct line developments — one braided story line's movement each (a want meets resistance, a choice is made, somebody pays, something carries over) — or an explicit short-milestone declaration (`scopeAssessment: 'SHORT_MILESTONE'` with a `shortMilestoneReason`) when it is intentionally a single-chapter cold open; L1 and CHAPTER_OUTLINE stay exempt. Never require more than two distinct line developments or a minimum chapter count as a universal condition for saving or chapterizing, and never list chapter premises, a chapter count, or a chapter list as span evidence — that turns L2 into a chapter list. A short cold open can directly become a chapter map when causally sufficient and explicitly declared; different branches need not share depth. A node that only restates one line's incident or a single scene is a scope mismatch: identify the larger causal arc and its downstream chapter cards instead of manufacturing a chapter-sized L3. Line span is evidence of useful narrative scale, not a chapter quota; a missing span proof at L2+ draws a WARNING, not a validity failure, and a short direct chapter map remains allowed when the approved ancestor and server workflow permit it.

### Chapter map is not the manuscript list

For "xây/tạo danh sách chương", inspect the current approved L3/ancestor branch and its existing Chapter Points first. Build only the missing approved `CHAPTER_OUTLINE` chapter cards and links through NovelOS proposal/validation/review, using the correct approved `stableId` and `sourceVersionId`. Read the resulting owner and ACTIVE Graph. `listStoryChapters` reports existing manuscript records (RAW/EDIT/PUBLIC), **not** whether planning cards exist or an L3 is complete. A chapter card without prose is PLANNED; prose without a complete chapter-map inventory must not be mistaken for completed chapterization. A zero-result manuscript inventory is not a request to create, delete or duplicate a Chapter Point. Fix an API software defect only under a separate, explicitly authorized coding task after live evidence establishes it.

### Chapter block (khối văn) is not span or batch

A chapter block is sized from the writing AI's memory (remembered chapters minus 10–20) and ends with a graph-consolidation pass; it is neither an outline span/line-span unit nor the 1–2 node scrum batch above, and it sets no chapter quota for any node. See `novelos-chapter-continuity` reference `chapter-block-graph.md`.
