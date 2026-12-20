# Progressive Graph Authoring — authoring handoff contract

Status: author-requested workflow design. This describes target behavior, not proof that every runtime operation is implemented.

## Purpose

L1 is a compact causal horizon and direct source index. L2–L7 add new, increasingly specific story material instead of simply subdividing the parent's text. Each deeper node reads the selected CURRENT/APPROVED immediate parent, relevant preceding and following nodes, direct source links, and any narrowly needed additions. Avoid recursively loading the whole canon repository.

Vertical semantic refinement, horizontal chronological continuation, and direct source provenance are THREE distinct kinds of relationships. Keep all three.

## Authoring packet — one batch at level k (k >= 2)

1. Pin active project/version, the exact APPROVED L(k-1) document and version, selected parent stable IDs, any adjacent node necessary to understand the boundary, and current protagonist/non-protagonist state.
2. Start with immediate-parent references to canon, characters, motifs, ideas, skills and approved resources; traverse only relevant exact owner/section paths. Use current version metadata. If a reference is stale, unreadable or incompatible, resolve it before authoring rather than blindly broadening to all canon.
3. Check the last child of the previous L(k-1) parent and the first child of the next parent when the batch crosses a parent boundary. Carry over place/time, decisions, relationships, pressure, promises, unresolved consequences, character knowledge and relevant state transitions. The narrative MUST NOT silently reset at an L1 transition.
4. Ask what NEW scene-generating cause the child adds: independent actor initiative, local conflict, choice, cost, revelation, economy/institution pressure, aftermath or relationship change. A mere paraphrase of L1 is inadequate. Preserve genuinely independent world motion.
5. Search NovelOS motifs/ideas/characters/skills/research only when needed. Classify each as READ_ONLY, REFERENCED, APPLIED or UNRESOLVED. Record exact resource identity, version/status and the concrete change it supplied. Do not link resources that were only browsed.
6. If source resources are insufficient, use bounded public research for *mechanisms* (schools, guilds, trade, logistics etc.), with URL/date, source credibility and scope; keep research advisory, NOT CANON. Create and activate a supported motif/resource owner before linking it when appropriate. Any new locked world truth requires an independently reviewed canon/entity owner proposal.
7. Each child re-links every exact canon/character/motif/idea/resource owner its content ACTUALLY uses, including those its parent already linked. Inherit access selectively, never clone all parent links. Store concise handoff with evidence/owner version, not full source copies.
8. Save a concise unit (one timeline milestone) with its own stable ID; exact parent document/version/stableId through refinesFrom; adjacent narrative successor/transition; direct typed references; unresolved questions and source ledger. Validate current parent, canon coverage, chosen resource usage, distinct new content and boundary handoffs.
9. Approval is separate from proposal save. After authorized approval, compare expected edges to ACTIVE projected graph and verify graph source knowledge version. Stale graph cannot establish that links are complete.

## Sequence across different parents

Example: L1-A -> L1-B. Children: L2-A1 -> L2-A2 -> L2-A3 => L2-B1 -> L2-B2. A3 must hand B1 a plausible exit/entry state even though B1 refines a different L1 parent.

Within the same supported ordered outline document/sibling sequence, data.next must connect adjacent L2 child IDs across the parent boundary. For different owner documents or sibling sequences, the existing runtime explicitly requires each sequence to keep its own null tail. Store an explicit *cross-boundary handoff record* with outgoing/incoming IDs and state evidence, pending a separately implemented/tested typed cross-owner continuation link. DO NOT silently create an invalid cross-owner data.next, and do not use refinesFrom to mean next.

## Link ledger

Every actual use records target owner/resource ID, kind, source path, current version/revision, role, usage state (REFERENCED vs APPLIED), from-parent flag, actual effect on this child and freshness. Parent references are navigation hints, not sufficient child provenance. Direct child links to an already parent-linked owner ARE required when genuinely used. Missing typed relation support is a NEEDS_RELATION_TYPE condition, not a reason to misrepresent mere references as applied usage.

## World Timeline handoff across semantic levels

**Separate three clocks.** (1) Outline graph sequence is a **plan** for future narrative causality; (2) the World Timeline / chapter-state records are **derived evidence of what written chapter versions actually establish**; (3) in-world chronology across time jumps, parallel threads, and worlds must be reconciled through sourced events, not simply assumed to equal chapter numbers. No outline node, motif, prediction or L2 research may update settled World Timeline as an accomplished event. Follow the existing [K11 chapter continuity and World State contract](../GPTs/K11_AI_WORLD_STATE_CONVERGENCE.md); do not create a second timeline store or settlement workflow.

### At L1 and at every L(k), k >= 2

1. Resolve the **latest eligible known World Timeline checkpoint at or before the already-written story boundary** via current NovelOS context, not the latest *planned* outline node. Record project, chapter number, chapter/document/version, source branch, checkpoint freshness and provisional/settled status. An unwritten story (zero current chapters) has **no chapter-derived World Timeline**; seed plans only from locked canon and confirmed source state, not fictitious chapter snapshots.
2. L1 maps broad proposed change against **existing verified history**, local world constraints and the reader's reveal gate. L1 must not settle, predict as fact or reproduce a complete temporal log.
3. For each L2–LN child, first load its approved immediate parent and narrow neighbors, including only the **relevant World Timeline/character-state summary** anchored to the last *written* chapter or the matching verified checkpoint. Reuse the parent's historical source pointers where still fresh. New pressure, choices, local events and prospective after-effects are **hypothetical planned state**, not Timeline truth.
4. Compare each child exit to the next child entry: world/location/time, faction and institution changes, resources, character positions, knowledge/POV and outstanding promises. Check particularly the final child of L1-A against the initial child of L1-B. Across a time skip or Hư/Chân-world boundary, make the transition explicit; never mistake narrative adjacency for the same instant or the same character memory.
5. Save only **planned change / proposed before→after constraints** and exact existing checkpoint IDs/versions in the outline's continuity sidecar **where supported**. Preserve provenance and uncertainty; do not assert a new settled World Timeline node or projection for an unwritten event. If the schema cannot express a proposed handoff, keep advisory evidence and flag the missing capability instead of forging graph links.
6. If the checkpoint or source version is stale/absent/ambiguous, inspect the nearest valid **earlier** settled prefix and selected intervening written chapters/deltas. Report the first unresolved gap; never fetch a chapter beyond the requested narrative boundary or read all canon as a workaround.

### Chapter boundary: read → write → derive → verify

- **Before writing chapter N:** use the exact selected chapter card and approved outline lineage, read the complete selected N−1 prose/version, then inspect the nearest valid World Timeline checkpoint **not later than N−1** and relevant Character Projections. Use a checkpoint as settled only if its source/branch/version agrees with the selected manuscript evidence; otherwise replay supported deltas provisionally from the last verified settled prefix. Unknown positions, injuries, power levels and knowledge remain unknown.
- **While planning:** judge potential foreshadow placement/payoff against **open threads and actual pre-chapter state**. Tentative conclusions cannot close threads or settle projections.
- **After writing:** derive worldDelta (timeline events, world changes, character states and thread developments) **only from the final saved prose/version**; empty categories are permitted. Preserve chapter/document/version identity. RAW/EDIT-derived state and character projections remain **PROVISIONAL**, distinct from the ACTIVE PUBLIC/authorized legacy settled checkpoint.
- **Settlement:** use the existing authorized World State settlement path for exactly the selected ACTIVE PUBLIC version (legacy APPROVED only where explicitly supported), not an outline approval or a RAW save. Do not quietly advance settled history, canon, foreshadow status, or original character profiles.
- **When chapter N changes:** identify downstream N+1… dependent deltas/projections and recheck freshness through the existing reconciliation workflow; retain versions/audit history and mark unresolved dependencies stale. Verify the current ACTIVE Graph separately—projected nodes or a successful API write do not alone prove all chapter/projection links are materialized.

### Acceptance examples

- An L2 outline written before Chapter 1 reads **no invented World Timeline checkpoint**; its before/after remains planned.
- L2-A last child and L2-B first child connect across a Hư-to-Chân cut without transferring memories or treating the scene change as a literal zero-time teleport.
- Planning chapter 12 reads a valid checkpoint at chapter 9 plus verified chapter 10–11 prose/deltas, **never** chapter 13; the inferred extension remains provisional until settlement.
- RAW chapter 12 generates a provisional worldDelta/character view, not a settled checkpoint; selecting a different PUBLIC version invalidates affected downstream evidence until reconciled.
- A motif/idea added in L3 does not create a historical event; only sourced chapter prose may produce a timeline delta.

## What each level contributes

- L1: broad causal change, turning points and high-value source links; neither a chapter quota nor complete canon copy.
- L2: new conflict/choices/social motion/secondary arcs between L1 anchors, plus explicit cross-L1 parent handoffs.
- L3–L7 when needed: tighter local decisions, consequences, supporting character agency, new applied motifs/resources, direct provenance and chronology. Stop at chapter-ready detail rather than enforcing seven levels.
- CHAPTER_OUTLINE: choose chapter-sized movement(s) from one or more selected outline units; bind directly used canon, resources, character and foreshadow candidates.
- Chapter Point: stable chapter node ID and own chronological next, exact CHAPTER document owner, version provenance (RAW/EDIT/PUBLIC/approved legacy distinct) and selected outline links. Relevant character projections are chapter-scoped state (location, knowledge, relationships, cultivation, wounds, motivation); mark provisional when inferred from RAW/EDIT, settled only under authorized world-state/publication workflow. Do not mutate original character canon automatically. Query open foreshadow threads and explicitly classify each as plant, continue, payoff, defer or irrelevant; a planned payoff is not a settled payoff without textual evidence and authorized settlement.

## Quality gates

- Fresh CURRENT project and APPROVED direct parent source; exact node IDs and versions, not title guessing.
- New causal contribution per child, independent world pressure, local choice/price and honest carryover to next node (including across parent change).
- All and only directly used owners/resource targets are linked on each child with evidence and active versions. New research stays advisory until made into authorized story owner.
- Chapter projection is grounded in selected chapter text and status-labeled; chapter version does not create a second chapter node; foreshadow lifecycle is verified and not invented.
- Post-approval graph audit checks full set of expected references, semantic parent and legitimate horizontal continuity against the current ACTIVE snapshot. If not synced, report separately.

## Acceptance scenarios

A. L2 children under L1-A and L1-B have A3→B1 continuity without inventing invalid cross-owner next.
B. Child uses its parent's motif and declares its OWN direct motif link; an unused parent motif is not inherited.
C. Child adds a new motif/idea from library; only APPLIED use becomes an applied-resource edge.
D. Public web research remains sourced advisory material until explicitly promoted through review.
E. Parent approved version changes: dependent branch reloads/validates only affected owner links.
F. Chapter from one/two Lk nodes links correct Chapter Point + owner-backed manuscript version, character projections and foreshadow candidates; RAW projections cannot override settled state.
G. A stale Graph never makes an outdated projected edge authoritative.

## Compatibility

Current supported refinesFrom, outlineUnits[].references, data.next and chapter owner/version pointers remain authoritative. Do not introduce direct graph table writes. Cross-owner chronological links, selective cached context packets and automated chapter projection/foreshadow reconciliation require separately tested runtime/API work if not already available; label that as implementation work, not as delivered functionality.
