---
name: novelos-graph-node-modeling
description: Decide when to create, reuse, revise or omit a stable Story Graph node in NovelOS.
---

# Story Graph Node Modeling

## Purpose
Help AI reason about node identity before proposing an outline, creative resource, character or continuity owner. Node creation is an authored data decision, not a request to edit graph tables.

A **node** is a uniquely identifiable, retrievable narrative milestone or separately owned entity/resource. Every valid supported library owner can have a node without ever being used in a story. A **node is not an edge**, a chapter quota, or a summary of all connected sources.

## Decision (in order)
1. **SEARCH** active/current owners and stable IDs. Match identity by exact owner ID/source path, then facts; never solely by similar titles.
2. **REUSE** when the same entity/milestone already has a valid node, including when linked from another scene or outline level. Do not duplicate an owner for each mention.
3. **UPDATE** when the same object needs new wording or a valid source revision. Preserve identity, source provenance and stable ID; changes to prose alone do not imply new timeline nodes or edges.
4. **CREATE** only when a *new, independently traceable thing* is needed: a distinct canon/entity/faction/location/artifact/resource owner supported by NovelOS; a new outline milestone; an actual chapter-map unit; or a distinct foreshadowing thread with at least one known endpoint.
5. **NO_NODE** for fleeting descriptors without independent identity/retrieval value. Unused motifs/ideas still retain their existing library nodes; do not invent links to make them seem used.

## Outline nodes
An ARC_OUTLINE unit is **one milestone in story sequence**, not a chapter and not a long timeline stored in its prose. Keep a concise story-facing statement — no fixed sentence count; length follows what the node must do — plus stableId, semantic level, source owner, order and precise links. The active Graph stores a `data.next` sequence within each current ordered sibling/document group; each such sequence has its own `null` tail, with no automatic cross-document or cross-resolution successor. Intermediate story events can be added as separate nodes without implying consecutive canon milestones. At L2+, put `refinesFrom` on **each child unit**, pointing to an exact current approved parent node (stable ID). The server resolves the link to the parent's current approved version; a link never pins a version. The document-level `refinesFrom` is only a scope hint; `parentId` is same-document hierarchy. Ask what new value the child adds — for example a new situation, pressure, action, choice, relationship, consequence, or understanding the parent does not already contain. If it only copies or re-slices part of the parent's content — even accurately — or only restates its parent or the whole-story root, warn and suggest a sharper refinement, or merge it back into the parent. Chapter span is a craft diagnostic, not a fixed minimum or a condition for writing. Scrum batches may deepen one or two branches while siblings remain unfinished.

Distinguish an owner merely **read**, a node **referenced**, a resource actually **used**, and an identity **verified**. A coverage flag does not prove an edge exists. Resolve typed references through the current owner and graph snapshot; preserve unresolved declarations as unverified diagnostics, never invent a node ID or materialize an unverified edge. An outline unit may validly have no canon reference.

For foreshadowing, create or reuse *one* stable thread when an endpoint is concretely located. High-level ARC nodes may defer actor appearances and endpoints to the deepest useful outline unit or chapter map without being treated as missing links. A missing second endpoint is a valid incomplete planning state.

## Same-pass node and references

Compose the short unit and its own exact current-source links together. Keep read-only context distinct from selected/actually applied owners. An applied motif gets a link immediately; an unused motif does not. For L2+, ensure real causal subdivision and exact immediate `refinesFrom` to the current approved parent node; keep `next` separate from lineage. Check intended links **before** the proposal and verify actual projected links **after** authorized approval. A saved node with missing edges is incomplete. Warnings must not block direct chapter writing or reverse reconstruction.

## Chapter linked-list identity

**Một chương logic chỉ có một Chapter Point** (ID ổn định `CHAPTER-0001` hoặc ID canonical đã được NovelOS cấp). Chính văn là **tài liệu CHAPTER (document owner)** liên kết bằng `documentId`; tài liệu và mỗi revision RAW/EDIT/PUBLIC **không phải** node, cũng không tạo `owner:document:<chapter-document-id>` như node `chapter` cạnh tranh. Chương chưa viết/RAW/EDIT/PUBLIC đều dùng lại Chapter Point đó. Dàn ý chương là nguồn hướng dẫn/quan hệ dàn ý, không phải Chapter Point thứ hai.

Mọi revision nằm dưới một `story_documents.id` với các `story_document_versions.document_id` tương ứng. Graph chỉ chiếu tham chiếu `chapterContent.documentId`, `activeVersionId` (tác giả chọn bản để xem/sửa), `publicVersionId` (bản PUBLIC đang phục vụ độc giả), và địa chỉ tra cứu lịch sử version. **Hai con trỏ có source-of-truth tại document owner**, không tạo nguồn chân lý độc lập trên node. ID phiên bản thay đổi **không được làm đổi chapter node ID, `data.next`, outline/canon/character links hay projection target**. Nếu nhiều document owners cùng khai một chapter number, trả `AMBIGUOUS`, không âm thầm gộp bản thảo.

Các liên kết với chương (sequence, outline/canon/reference, hình chiếu nhân vật tại chương) đều nhắm **node chương**; `chapterVersionId` chỉ là provenance để lấy đúng văn bản/chứng cứ, không phải một node/target. Lúc kiểm tra Story Graph, kiểm cả đường từ Chapter Point tới đúng document owner và 2 con trỏ phiên bản trên ACTIVE snapshot; đồng thời đọc lại document owner để xác minh freshness, không tin mỗi bản chiếu.


Each chapter node has `data.next`, the exact successor chapter node ID, or `null` at the tail. The predecessor is resolved by finding the chapter node whose `data.next` names it. Keep chapter ordering separate from content, character projections, outline and canon/reference links. Never duplicate chapter nodes just to represent the next/previous relationship.

## Planned outline sequence versus established World Timeline

The **outline node** is a milestone in a proposed sequence; it does **not** represent a settled chapter World Timeline snapshot. At L1–LN, keep verified source chapter/checkpoint references only where actually needed to constrain a proposed turn. Store possible future before/after states as **planned** continuity evidence, not a Character Projection or historical World State event. When children cross parents/time/worlds, validate the local outgoing/incoming state and preserve exact parent lineage plus legal horizontal sequence/handoff.

For a **written** Chapter Point, link back to the exact chapter document and source version. Character Projections and timeline deltas derive from evidenced prose and retain provisional versus settled status; chapter plan approval cannot establish them. If a previously written chapter changes, dependent later states may be stale even while Chapter Point IDs and outline links remain stable. See [K11](../../docs/GPTs/K11_AI_WORLD_STATE_CONVERGENCE.md) and the [progressive World Timeline contract](../../docs/architecture/progressive-graph-authoring-contract.md#world-timeline-handoff-across-semantic-levels).

## Minimum candidate fields
- stable identity; node kind; compact label/summary; project/global scope; lifecycle status;
- exact source owner ID/path and CURRENT version, when available;
- for an outline: resolution level, order, its exact `next` ID (or `null` at the single tail), immediate approved parent link evidence, and references with real target IDs;
- provenance, never a copy of entire canon, manuscript or skill contents.

## Boundary and output
Return `CREATE | REUSE | UPDATE | NO_NODE | NEED_REVIEW`, the owner/node ID (or a proposed stable ID), evidence and reason. Resolve missing owners through the applicable NovelOS proposal/review workflow; never fabricate an owner just to satisfy a dangling reference. AI does not directly insert graph records, activate snapshots, approve its proposals without permission, or change system workflow stages.

## Chapter blocks create no node

A chapter block (khối văn) is an AI memory-paced working rhythm, not a story object: never create a block node, and the end-of-block graph-consolidation pass only reuses/updates existing Chapter Points, entities and threads evidenced by prose (see `novelos-chapter-continuity` reference `chapter-block-graph.md`).

## Failure cases
Two Chapter Points cho cùng một chapter number; dựng node chính văn theo mỗi version; hai con trỏ version không khớp owner; Two nodes for the same person; a new stable ID after a wording edit; a separate arc node for every chapter; a timeline packed into a single node; a global motif cloned to every project; using an old proposal as the current parent.

## Progressive refinement and chapter state

See [Progressive Graph Authoring](../../docs/architecture/progressive-graph-authoring-contract.md). Outline child nodes must add distinct causal change while reading current parent and narrow neighbors; only directly used inherited/new owners are linked. A stable Chapter Point also traces its manuscript owner/version, scoped character projections marked provisional/settled, and open foreshadow candidates assessed for plant/develop/payoff/defer. A RAW chapter does not mutate settled character canon, and chapter version changes never create duplicate Chapter Points.
