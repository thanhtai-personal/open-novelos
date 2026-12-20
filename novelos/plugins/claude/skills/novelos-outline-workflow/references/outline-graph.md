# Outline graph, structured data and foreshadowing

Read when building the outline payload.

## Compact outline graph and selective canon loading

An `ARC_OUTLINE` node is a **short, indexed navigation unit for a meaningful causal movement**—not a chapter, scene beat, long manuscript, or serialized chapter list. Its **narrative scope may cover many chapters**; the stored description stays compact. At L3 resolution, it must organize substantial downstream development, not merely rename a scene/chapter. Descendant chapter cards live in a separately approved `CHAPTER_OUTLINE`, linked via actual `refinesFrom` to the current approved arc; a Chapter Point is a distinct stable child identity, not an L3 stand-in. Record one central direction/change and any essential unresolved question. Show timeline progression through graph sequence and refinement links—not a timeline field, recap, nested events or embedded chapter list. Intermediate nodes may be inserted between canon milestones when they add genuine causal resolution.

Store **links rather than source copies** in the graph or continuity sidecar:
- persistent `stableId`, exact `refinesFrom` parent node, and the exact `next` outline node ID (or `null` at the single tail) in one chain across the current outline; infer previous from the inverse pointer and keep ordered child/related node IDs where available;
- exact references to relevant canon, character, faction, place, technique, event, timeline and foreshadow owners; include source path, version/freshness and relation/purpose if supported;
- only a few indispensable locked facts, actor-state constraints and unknowns.

Use node-owned links to build a **minimal context packet** for L(k+1), chapterization and writing: selected node → ancestors and relevant neighbors → only required owner sections. When links/versions change, remap only the affected source/branch, not the whole canon library. Never fabricate target IDs or treat summaries as stronger than their sources.

Every canon record is optional creative material. Ignore `option`/`required`/`hard`/`soft`, approval state and legacy labels when deciding whether to follow it; preserve metadata unchanged. Use, adapt, combine or omit by reader pull, emotion, agency, causality, payoff and continuity. Canon divergence alone is not an integrity error. Preserve active-manuscript events, choices, consequences, character states and POV unless the author requests a change. Never mutate owners or falsify Graph/version/provenance/approval. Linked canon is context, not a command; it does not dictate node/chapter counts or routes.

A **short** node may direct material for 5, 10 or 100 chapters: narrative scope, **not content length or a quota**. Do not split a node to make it verbose, and never map nodes to chapters one-to-one. Chapter cards stay in a separate `CHAPTER_OUTLINE` linked to the approved graph. Judge chapter-readiness from linked material; a four-beat cold open alone proves neither a sustainable arc nor four outline nodes.

## Structured outline data

For structured ARC_OUTLINE proposals, `contentJson.outlineUnits` is the graph source and readable Markdown is its companion.

- Each unit needs a persistent `stableId`, type, title, and positive sibling order.
- `parentId` is same-document hierarchy only and must reference another unit's `stableId` in that outline.
- Cross-level lineage uses `outlineUnits[].refinesFrom` on each child to the exact current approved parent node (stable ID). The server resolves the link to the parent's current approved version; a link never pins a version. `contentJson.refinesFrom` is only a scope hint; `parentId` is same-document hierarchy.
- ARC_OUTLINE L2-L7 must refine exact units from the immediately previous semantic level. The only same-level exception is max-depth chapter packaging: a CHAPTER_OUTLINE at L7 may refine exact CURRENT/APPROVED L7 ARC units from its declared sourceOutlineVersionId, because L8 does not exist.
- Every AI-created unit must carry structured `references[]` for the current canon, character, motif/resource, faction, place, event, technique, timeline, or foreshadow owners it actually uses. Prefer exact current `ownerId`/`sourcePath` for canon/entities and `resourceId` for motifs/ideas/skills; NovelOS resolves them to active graph node IDs with owner/version freshness. A child inherits no blanket canon set: link the relevant parent subset and add newly needed owners. Never copy all parent links for coverage. Empty `references[]` is valid when no specific owner was used; never manufacture a link for a schema or review gate.
- A reference to a deleted, stale, superseded, deprecated, ambiguous, or non-current owner/node is invalid. Refresh and remap only the affected links; do not reload the whole canon library.
- Do not submit hand-built graph node records or links when NovelOS derives them from outline units.

## Same-pass references, validation and verification

Apply PROJECT creative guides when available, then the guidance routed in `outlineCapabilities`. After `prepareOutlineContext`, distinguish per-unit `READ_ONLY`, `REFERENCED`, `APPLIED`, `UNRESOLVED`. In the **same** `createOutlineProposal` candidate, declare `outlineUnits[].references[]` for exact current canon and deliberately applied motif/idea/skill, plus character appearances and foreshadow endpoints only when placement is established at this resolution. Deferring participants/endpoints to the final useful level or chapter map is allowed, not a missing-link warning. Do not copy the parent's whole reference set: an inspected motif is not used; an applied one must be declared now.

For each child, check meaningful causal decomposition and exact `outlineUnits[].refinesFrom` to its own immediately approved parent. A child that only copies or re-slices parent content—even accurately—is not a refinement: it must add new value (situation, pressure, action, choice, relationship, consequence, or understanding the parent lacks) or merge back. Check `next` separately as outline-wide sequence. Before saving, compare targets against references, duplicate/old-version IDs, direction, scope and foreshadow endpoints; run `validateOutlineCandidate` on **that same candidate**. Creative insufficiency triggers reviewable warnings, not chapter quotas or a blocked workflow.

After explicitly authorized `approveReview`, refresh CURRENT/ACTIVE and use `getStoryDocument(auditGraph=true)` with active Story Graph evidence to compare expected and projected relations. If any link is absent or wrong, report exact relations and an owner-first reconciliation/rebuild route. **Do not report node + Graph complete merely because proposal or approval succeeded.** Direct author chapters and subsequent reverse construction of outline/canon/links remain allowed.

## Foreshadow lifecycle across outline refinement

Foreshadowing is progressively resolved: high-level outlines can defer actor appearances and placement/payoff to the final useful refinement level or chapter map. Do not invent links or flag missing ones for unlocated endpoints.

- Create or reuse a foreshadow node when an endpoint is concretely located at the current resolution, not while it is a broad possibility. Known placement without payoff, or payoff without placement, is valid and remains `INCOMPLETE_UNPAID`; do not wait for both endpoints to register it.
- Use one stable foreshadow ID for the same promise across the whole story. Refinement moves its endpoint links; it does not create a new foreshadow node for every level.
- An outline unit that carries the placement or payoff should reference the exact foreshadow graph node with `references[].type = "FORESHADOW_PLACEMENT"` or `"FORESHADOW_PAYOFF"` and `references[].id = <exact foreshadow graph node id>`.
- When L(k) is refined into L(k+1), every foreshadow endpoint attached to the parent scope must move to the most specific child unit that actually carries that placement or payoff. Do not leave the primary endpoint on the parent after a child location is known.
- Continue this migration through every semantic level until chapterization. At chapter-list/chapter-map resolution, move the endpoint to the exact chapter mapping while preserving the same foreshadow ID.
- Outline mapping is planning truth, not prose evidence. Both outline endpoints produce `MAPPED_UNPAID`; only actual chapter/prose evidence for placement and payoff can produce `PAID`.
- If refinement has not yet resolved which child carries an endpoint, keep the link at the deepest level that is actually known. Never guess a deeper child just to satisfy the rule.
