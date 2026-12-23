---
name: novelos-graph-edge-modeling
description: Model exact, evidence-backed and correctly typed Story Graph relationships for current NovelOS story owners.
---

# Story Graph Link Modeling

## Definition
A **link** is a typed, directed relationship from one stable node to another. It says *how these particular nodes relate*, not merely that both names exist. Source and target nodes must be valid, identity-checked and resolvable in the applicable Graph snapshot. The source node owns the target ID in `data_json`: `next`, `parentId`, `characters`, `canons`, `motifs`, `resources`, or typed `links` as appropriate. A drawn or returned edge is derived from those node fields; there is no persistent edge table.

## When to link
- **Every valid explicit `outlineUnits[].references[]` on a CURRENT/APPROVED outline unit MUST project to a typed node-owned reference link** to its exact owner/resource node. Missing an appropriate schema relation is a modeling issue for the runtime, not permission to silently drop the reference.
- **Refinement is not a source whitelist:** `refinesFrom` is an immediate approved *outline parent* edge, not a restriction that L(n+1) may reference only owners already attached to L(n). Read parent links first, then search and resolve additional canon/character/resource owners required by the child's finer narrative detail. Each L(n+1) unit owns its independently selected `references[]`; do not mirror the parent set or block genuinely new references.
- **Level-aware coverage:** a high-level L1/Lk node is not missing a link merely because a deeper child will later need specialist owners. Audit exact links declared and sources genuinely used by that node at its current resolution, not the hypothetical aggregate set needed by all descendants.
- `refinesFrom`: unit in the deeper semantic level points to exactly the currently approved immediate parent, as `outline_refines_parent`. Distinguish cross-document refinement from same-document `parentId`; never infer lineage from title or sort order.
- **Outline linked list:** each current outline node has `data.next` pointing to the successor within its own ordered sibling/document sequence, or `null` at that sequence tail. No automatic successor across separate outline owners, resolution levels, or different sibling groups; cross-level refinement uses `refinesFrom`. `sequence_next` is derived from node links.
- **Chapter linked list:** every actual chapter node has `data.next` pointing to the next chapter node ID, or `null` at its tail. Chapter order is a separate chain from outline order and is independent of candidate outlines, character projections, canon/resource/reference links, and chapter content provenance. Do not turn a semantic link into `next`.
- **Chapter document/version boundary:** the `CHAPTER` document owner and all RAW/EDIT/PUBLIC versions are **not Graph nodes**. They are referenced from the single stable Chapter Point via `chapterContent.documentId` and the owner-backed `activeVersionId` / `publicVersionId` pointers. An explicit `CHAPTER_SOURCE` reference resolves to the Chapter Point (using verified owner identity and chapter number), **not** `owner:document:<chapter-id>` or a version ID. All chapter-related canon/outline/character/projection relations terminate on the Chapter Point. `chapterVersionId` in evidence is provenance only; never use it to create or identify graph nodes. Refuse ambiguous duplicate chapter owners rather than guessing.

- `semantic_owner_source`: outline node points to its exact owning document/source.
- Explicit foreshadow placement/payoff: connect a specific unit to the same stable thread when its endpoint is actually located. It can remain deferred until the deepest useful outline level or chapter map. Move known endpoints to precise children when available; do not clone them or demand premature high-level actor/foreshadow edges.

## Choose the link's semantic meaning
| Evidence in source | Meaning |
|---|---|
| Explicit canon reference | `canons` or an equivalent typed canon link |
| Character explicitly participates/appears | `characters`, with appearance semantics |
| Character owner consulted, without character present | Typed character-reference link, **not** `appears` |
| Idea/motif/style/skill/research referenced only | Typed resource-reference link; **not** an assertion that it was applied |
| Resource demonstrably applied to unit or settled prose | `motifs` or `resources` with usage evidence |

Do not conflate *mentioned*, *referenced*, *appears*, *applied*, and *canonized*. If the current schema supports only a narrower relation, return `NEEDS_RELATION_TYPE` for implementation/review rather than invent false usage. A reference declared on a valid active node must still be representable as a node-owned link.

## Single-pass reference decisions

Before storing a node proposal, classify each resource independently as `READ_ONLY`, `REFERENCED`, `APPLIED` or `UNRESOLVED`. Author a typed reference in the **same candidate** for each genuinely relevant owner (including a deliberately applied motif), not as an after-approval repair; do not link resources merely read for context. Reference does not imply applied use. Child units do not inherit all parent links.

Check exact CURRENT owner ID/version and scope, target relation/role and direction, duplicate IDs, `next` successor, per-child `refinesFrom` and known foreshadow endpoints. Parent version changes demand dependency rechecks, never silent old-version reuse. After permissioned approval compare intended links against ACTIVE node-owned relations and Graph projection; content saved is not link verification. Report missing/wrong edges precisely. No direct edge-table writes or fabricated IDs; creative warnings stay advisory.

## Validation before proposing
1. Determine exact source and target stable node IDs in the CURRENT owner/snapshot.
2. Identify relation role, direction, source reference and whether usage/appearance is actually supported by text or structured evidence.
3. Resolve GLOBAL vs PROJECT targets without duplicating the library node.
4. Search the source node for an **identical logical link** (source, target, relation kind/role, current context). Keep it; don't duplicate target IDs for different historical reviews.
5. Only propose insert/update/removal based on the ACTIVE source. Historic proposals and stale/soft-deleted owners remain audit history; they do not supply CURRENT links.
6. Do not inherit all references from parent outline nodes to children: every descendant links only to relevant directly declared or proven targets.

## Output contract
For each candidate, return `sourceNodeId`, `targetNodeId`, `relationKind`, `role`, `evidenceSource`, `status` in `KEEP | CREATE | CHANGE | REMOVE | NEED_REVIEW | NEEDS_RELATION_TYPE`. No direct writes. NovelOS runtime owns validation, persistence, snapshots and approvals.

## End-of-block link completion

At a chapter-block (khối văn) boundary, missing **verified** links are completed in one consolidation pass (`completeStoryGraphLinks`, `dryRun` first) under the same evidence rules above: prose-evidenced relations only, no links from outline plans, no closing unreturned foreshadowing, and no deferring same-pass links from inside the block to block end.

## Anti-patterns
Silently omitting valid `references`; turning every reference into `uses_resource`; assuming every mentioned character is present; copying all parent links downward; linking by a guessed ID; restoring old-version links into ACTIVE; requiring an arbitrary edge count or creating a persistent edge row.

## Cross-parent narrative handoff and reference reuse

See [Progressive Graph Authoring](../../docs/architecture/progressive-graph-authoring-contract.md). Vertical refinesFrom and horizontal next/continuation represent different facts. At a boundary between L1 parents, validate previous L2 child's exit state against next L2 child's entry state. Preserve legal tails for separate owner sequences; do not invent cross-document next. Each child re-declares exact typed source references it ACTUALLY uses even when parent already linked them, and does not clone unused links. Report NEEDS_RELATION_TYPE instead of turning references into false applied-usage edges.
