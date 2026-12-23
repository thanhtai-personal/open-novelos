---
name: novelos-graph-integrity-audit
description: Audit current NovelOS graph nodes and node-owned links against authoritative CURRENT approved story source.
---

# Story Graph Integrity Audit

## Goal
Compare current source truth with its Story Graph projection before relying on graph navigation for outlining, chapter mapping and writing. Skill diagnoses and recommends fixes; runtime owns reconciliation and approved state.

## Scope
Snapshot must be ACTIVE for the selected project. Traverse CURRENT/APPROVED source owners only. Keep old-version links/reviews and superseded snapshots as history rather than importing or rewriting them to patch the active graph. Do not reinterpret pending proposals as settled story.

## Audit procedure
1. **Node coverage:** enumerate valid current outline units and independently managed library owners; confirm a unique node with matching identity, kind, status, scope, and provenance. A library resource need not have usage links to be valid.
2. **Structure coverage:** derive immediate cross-level `refinesFrom`, same-document `parentId`, ownership, and known foreshadow endpoints. Compare source–target–type–direction with links stored on nodes in the active snapshot. Report unresolved creative parents or targets as warnings; never invent a link.
3. **Reference coverage:** enumerate every valid `references` declaration on current units, resolve the exact target owner and confirm a node-owned link of the correct **reference meaning**. `references` must project, but must **not** be labeled as actual use without evidence.
4. **Usage/appearance:** separately verify claims of actor appearance, idea/motif/skill usage, or foreshadow payoff against directly recorded story evidence. At early L1/L2, deferred actor appearances or foreshadow endpoints are not missing links until explicitly located at that level. A target not referenced or used is not a missing link.
   **Cross-level source scope:** `refinesFrom` checks the immediately approved outline parent only; it does **not** restrict the child's canon, character, motif, idea, skill or other resource targets to that parent's references. L(n+1) may discover and declare additional valid owners at its finer semantic resolution. Verify the child's independently selected references without demanding either a copy of all parent links or that new child sources be retroactively linked on L(n).
   **Resolution-aware completeness:** distinguish broken/missing declared edges from speculative source-coverage suggestions. Audit L1 against L1 macro facts and actually applied resources, not the detailed research inventory that L2/L3 will need. Report a gap only where an owner is necessary to ground a concrete claim at the node's **current** level; never call L1 incomplete merely because a deeper node needs more sources.
5. **Integrity:** detect dangling target IDs, duplicate logical links, wrong targets/direction/type, stale source provenance, inherited unrelated references, and leakage from old proposals/versions. Visual edges are derived from node links, not audited as stored rows.
6. **Outline linked list:** follow `data.next` separately in each ordered outline sibling/document sequence. Require one head and `null` tail per sequence, unique predecessors, no cycles/branching, and no implicit `next` crossing documents, sibling groups or resolution levels.
7. **Chapter linked list:** follow chapter `data.next` as its own chain. Flag cycles, branching, wrong-kind destinations, incorrect chapter order, or a non-null tail. Do not confuse character projections or canon links with chronological links.
   **Chapter identity/version audit:** for each logical chapter there must be exactly one Chapter Point even when RAW, EDIT and PUBLIC all exist. Confirm `chapterContent.documentId` resolves to one current CHAPTER owner; its RAW/EDIT/PUBLIC revisions live only in that document's version history. Compare `activeVersionId` (editor selection) and `publicVersionId` (reader publication) on the Graph with the owner pointers, verifying each selected version belongs to that document and the correct branch. A version change must preserve chapter node identity and attached links. Flag stray `owner:document` nodes of kind `chapter`, duplicate chapter numbers, edges pointing to prose/version IDs, mismatched or stale pointers, and broken chapter-projection endpoints. Treat ambiguous owners as unresolved, not as an automatic merge.

8. **Downstream handoff:** traverse chapter → immediate outline → ancestor/adjacent nodes → only necessary canon/character/resources. Verify this path can retrieve accurate minimal context without loading the whole library.

## Approval-time expected-vs-actual reconciliation

Preserve the proposed **per-unit** expected set of exact current canon/character, actually applied motif/idea/skill, foreshadow, `refinesFrom`, and `next` links. After authorized approval refresh the ACTIVE graph and compare source, target, role, scope and version—not just counts. Three used canons plus two used motifs require all five correct edges; zero chosen motifs require zero motif-use edges.

A changed parent/source version requires a targeted dependency audit and remap warning without staling unaffected branches. When content is saved but the projection is missing or wrong, classify `GRAPH_NOT_VERIFIED`, name exact missing/wrong relations and reconcile through source owner/runtime before retry. Do not call the node-and-links task complete until ACTIVE projection matches; do not turn editorial warnings into authoring bans.

## Chapter-block consolidation audit

The end-of-block (khối văn) consolidation pass reuses this audit scoped to the block just written: timeline/world-state freshness across the block, prose-evidenced entity/relation/thread coverage, missing verified links, and Character Projection currency. Report what stays provisional, pending or missing; a deliberate canon deviation is not a BLOCKER, and the block boundary itself creates no node or quota.

## Classification
- `BLOCKER`: graph data is corrupt or unsafe to use, such as dangling target IDs or historical links passed as current.
- `WARNING`: a declared creative reference, lineage, or sequence lacks a correctly typed node link; ambiguous reference semantics, weak evidence for appearance/usage, or unresolved lifecycle/freshness to review.
- `OK`: source and projection agree. Unused unlinked GLOBAL/PROJECT resources are **normal**, not an issue.

## Output
Concise report grouped by type: expected from CURRENT source, present, missing, wrong-role, wrong-target, duplicates, historical-only. Include exact affected node IDs/owner paths when diagnosing. Propose owner-first corrections, rebuilding Graph only through authorized runtime process, then rerun the audit against the **new** active snapshot. Do not change canon/outline or historical review rows merely to make aggregate counts match.

## Invariants / regression examples
- Pure wording edit leaves stable IDs and graph structure unchanged.
- Two successive rebuilds from identical active source produce identical logical nodes and links.
- Switching EDIT/RAW/PUBLIC selections keeps one stable Chapter Point, unchanged graph links and separate current editor/reader pointers; no prose/version node is materialized.
- Former proposal links do not leak into active snapshot.
- A valid resource reference is linked even if there is no use evidence; an unused library motif stays as a standalone node.
- 100% of valid explicit relations are represented with correct semantics, not just a target total.
