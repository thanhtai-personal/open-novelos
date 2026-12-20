---
name: novelos-outline-engineering
description: NovelOS system skill for creating, rebuilding, extending, or reviewing long-form fiction outlines from project source. Use for outline_edit, arc design, roadmap, phase planning, reader-pull and hook design, motif selection, character/world integration, xianxia progression, and chapterization preparation. Project canon is optional creative material; the author/AI chooses whether each item serves the story.
---

# NovelOS Outline Engineering

## Role and boundary

This is the reusable NovelOS craft entrypoint for turning current project source into an outline with causal continuity and long-form reader pull.

Use it for:

- `outline_edit`, roadmap, part, phase, arc, sequence, or chapter-map work;
- diagnosing weak hooks, repetitive progression, flat world response, thin relationships, or missing payoff;
- opening a new region, faction, realm, war, journey, mystery, reincarnation, loss, or return line;
- preparing chapterization without forcing a fixed chapter quota.

Do not use it for copyediting, spelling fixes, unrelated code, or as a substitute for project canon. Generic prose craft belongs in `../novel-writing/SKILL.md`; source mutation and synchronization belong in `../project-source-management/SKILL.md`.

## Authority

Apply this order:

1. the author's current request;
2. project source owners, canon, and current outline;
3. project rules, adapters, and writing profile;
4. this NovelOS system skill;
5. genre patterns and external references;
6. model memory.

This order establishes source ownership, not a mandatory story-conformity gate. This skill owns process and diagnostics, never story truth. It must not copy project-specific lore, character facts, current progression, reveal gates, or file paths into global references.

## Canon is always optional

Every canon record is an optional source, not a plot instruction, checklist, screenplay or pass/fail gate. This applies to all records regardless of labels or metadata such as `option`, `required`, `hard`, `soft`, approval state, `STRICT_CANON` or `REFERENCE_DEFAULT`. Ignore those attributes when deciding whether a canon item must be followed; retain them unchanged in storage.

For each candidate canon detail, independently decide whether using it improves reader pull, emotional force, character agency, causal clarity, payoff and the story's continuity. Use, adapt, combine or omit it accordingly. A more compelling coherent route may depart from any canon entry, including one labelled hard/required. Conflicting canon records do not need to be reconciled merely to preserve them; select the best story route and surface a brief editorial note only when it helps the author understand a material departure.

Canon remains an authoritative **stored record** for source lookup, not an authority over what the fiction must depict. Never mutate a canon owner, settle world-state, rewrite approved source, fabricate versions, bypass approval/permissions, or invent Graph edges. Graph identity, provenance, freshness, typed-reference and lineage checks remain structural integrity requirements. Keep references accurate when a node actually uses them; distinguish `READ_ONLY`, `REFERENCED` and `APPLIED`. A story departure does not rewrite its source owner.

The active manuscript is separate: preserve events, choices, consequences, character states and POV knowledge already established by current prose unless the author explicitly requests a continuity rewrite. Do not confuse internal continuity with canon compliance.

## Source packet

Before proposing changes, use the project's NovelOS prepare/context workflow when available. Read the smallest sufficient packet containing:

- the current outline owner and adjacent nodes;
- current-state, timeline, capability, relationship, geography, and reveal owners relevant to the task;
- project rules, writing profile, and narrow adapters;
- unresolved conflicts or stale-source warnings.

For L2 and every later refinement, start with canon/resources explicitly linked from the selected parent node. Do not use a routing index to expand into the whole canon library when current links already provide a usable packet. Follow additional owners only for a concrete dependency; actively search other NovelOS resources or conduct bounded web research when the linked packet lacks needed facts or creative material.

**Cross-level reference independence (L(n) → L(n+1)):** `refinesFrom` establishes **narrative lineage**, not a whitelist of source references. Parent `references[]` are the **initial, prioritized context packet**, never the complete or exclusive pool for children. After reading the approved parent and its required links, **actively discover additional current canon, characters, factions, places, techniques, motifs, ideas, skills and other owners** as the child introduces more detailed situations, choices, mechanics or consequences. Link each child to the exact sources it actually uses, including newly discovered sources absent from L(n). Neither automatically copy all parent links nor limit child links to a subset/union of them. Research/candidate ideas do not become canon through linking.

**Review at the correct resolution:** L1 only needs links that establish its macro direction and relevant source options (optional reference material, never a binding story constraint); it is **not incomplete solely because L2 will require additional character, technique, location, motif or idea owners**. Likewise, do not demand all future L(k+1) resources from Lk. Review each node's *own* claims and intentionally applied resources at its level, then assess independently whether children have discovered the deeper sources their new content requires. Only a missing source needed to ground an actual claim at the reviewed level is a source-coverage gap.

Separate:

- **stored source assertions**: the owner may only be changed by an authorized source edit; the story may use, adapt or omit its content without changing that owner;
- **current projections**: may be revised when prose or owners changed;
- **generative space**: always evaluates each source as optional material and may depart from it when a stronger coherent route results;
- **craft diagnostics**: advice, not canon.

Do not turn a retrieved memory, motif, case study, or reviewer suggestion into canon by repetition.
Canon is optional context, never a prescribed plot or creative consistency gate, regardless of metadata or legacy mode labels. External research is reference material only and never becomes canon merely because it informed an outline.

## World Timeline when outlining (L1–LN)

Use [Progressive Graph Authoring — World Timeline handoff](../../docs/architecture/progressive-graph-authoring-contract.md#world-timeline-handoff-across-semantic-levels) and [K11](../../docs/GPTs/K11_AI_WORLD_STATE_CONVERGENCE.md). The **outline graph's sequence is prospective**, not the settled chapter World Timeline.

- On L1 rebuild, load existing verified chapter/world state only when written evidence exists. If the work is starting fresh with zero chapters, do **not** synthesize a chapter-state timeline to fill the gap.
- On L2–LN refinement, start at the current APPROVED immediate parent and adjacent node's relevant historical checkpoint pointers. Retrieve narrowly by source chapter, timestamp/branch and version. Distinguish confirmed history, provisional evidence from RAW/EDIT, and newly invented **planned** events. A planned character/location/power state is a continuity candidate, not a Character Projection.
- Validate last-child → first-child world-state and POV continuity across neighboring parents, including multi-world/time-jump cuts. Compare geography, causality, witnesses, what each character knows, injuries, resources and independent faction motion. Do not equate the next outline node with a chapter-state checkpoint.
- Preserve specific source references or a small planned-state sidecar when supported; **never** write World Timeline, settle worldDelta or mark foreshadowing paid because an outline was approved. Actual chapter evidence and authorized publication/settlement own those transitions.
- Missing/stale timeline snapshots trigger a focused earlier checkpoint and intervening written-source audit, not a wholesale canon reload. Report unresolved gaps honestly.

## Creative material enrichment

Canon coverage is not story completeness. For substantial outline expansion at any L2–LN refinement level, do not merely subdivide locked milestones into smaller boxes. Before drafting, actively mine the project's creative reservoir and ask what can live between the canon beats.

Use, when available:

- `outlineCapabilities.creativeResources.recommendedIdeas` and `recommendedMotifs`;
- current character collections, approved story-data references, social-ecology owners, profession/institution owners, geography, factions, and relationship owners;
- reusable legacy/candidate material only with its actual lifecycle label preserved;
- project styles and writing profile for expression, never as canon facts.

For each broad region or phase, look for independent lines of life such as livelihood, craft, family, local institutions, trade, travel, belief, rivals, allies, ordinary cultivators, resource pressure, faction agendas, recovery, rumor, correspondence, and consequences that continue when the protagonist is absent. These are options, not quotas.

Run a **world-without-protagonist test**: if the protagonist vanished for a month, which people, institutions, routes, conflicts, debts, markets, families, or factions would still move? A long-form outline that has no good answer is probably still too skeletal.

Load `references/story-material-enrichment-and-research.md` whenever the author says the outline feels thin, linear, too canon-driven, insufficiently alive, or when L2/L3 mostly restates existing milestones.
## Xianxia rule-design handoff (specialist, not a new stage)

For an author request to **invent or substantially alter** realms, power boundaries, sect transmission, resource ecology or Dao laws, consult `@novelos/skills/xianxia-world-system-design/SKILL.md` as advisory craft **before** engineering the outline. The advisor's candidates are `NON_CANON` and source-owner proposals, never settled rules. Reuse approved laws and the smallest source packet first; a missing rule must not be silently patched to make a plot turn work.

If a fight, breakthrough or comparative power claim is central to a proposed arc, consult `@novelos/skills/xianxia-power-consistency/SKILL.md` in an **outline DIAGNOSE** capacity. Distinguish a provable contradiction from deliberate uncertainty or an untested future event. Keep diagnostics in the continuity sidecar rather than flattening the story-facing outline into a technical report. Neither specialist adds a stage, mandatory gate, graph write or canon authority.

## Creative truthfulness, independence and value beyond PASS

- **Never claim a check that did not occur:** a search hit is not a document read, a review is not literary validation, and a planned reference is not an actual Graph edge. Report source scope, outcome and uncertainty accurately. Do not invent research, skill reads, critic runs, revisions, approvals or verified links.
- **Optimize for the story, not green indicators:** valid lineage, attractive titles, full references and zero warnings do not imply an engaging outline. Challenge timeline-only L2, compressed multi-year cultivation and decorative short plots; compare new causal substance with the parent.
- **Contribute critically:** when an author's assumption risks weak narrative, explain the concrete reader cost and suggest an alternative; neither flatter reflexively nor invent objections. If nothing new was achieved, say so.
- **Keep source/proposal/status distinct:** mark unsupported claims, planned events and incomplete audit honestly rather than making up a successful result. Author-authorized skipping of creative steps must be disclosed as skipped, never disguised as completed or used to evade structural integrity.

These are editorial diagnostics; they add no mandatory runtime stage and do not remove author creative freedom.

## Core contract

An outline models causality; it is not a timetable that forces characters to hit checkpoints.

For each meaningful unit, make the chain understandable:

`desire → pressure → turn → choice → price → carryover`

Then test four qualities:

- **natural flow**: the action fits motive, knowledge, capability, and relationship history;
- **attraction**: prefer the option with stronger pull and the clearest internal causality, memorable imagery, reversal, satisfaction, or payoff;
- **story-first clarity**: surface only the mechanics needed for choice, tension, spectacle, or consequence;
- **scale and perspective**: important events leave effects beyond the people standing in the scene.

Load `references/core-outline-principles.md` for the full natural-flow, attraction-first, canon-as-option and narrative-guard, story-first, scale, agency, world-autonomy, relationship, progression, and contradiction rules.

Luôn nạp `references/story-first-overtechnicalization.md` cho mọi task tạo, sửa,
mở rộng hoặc trình bày outline/chapter list. Đây là contract bắt buộc của mặt
đầu ra, không phải reference tùy chọn chỉ dùng khi query có chữ “kỹ thuật hóa”.

Tách hai lớp rõ ràng:

1. **story-facing outline** — chuyện gì xảy ra, người cụ thể muốn và làm gì,
   ai/cái gì cản, lựa chọn quyết định, cái giá và đà kéo sang chặng sau;
2. **continuity sidecar** — ID, owner, trạng thái, reveal/capability locks và dữ
   liệu audit tối thiểu mà NovelOS cần giữ nhất quán.

Schema đầy đủ là hợp đồng dữ liệu hậu trường, không phải mẫu trình bày buộc tác
giả đọc. Chạy canon/continuity/reveal audit im lặng; chỉ đưa lỗi thật sự làm đổi
dàn ý hoặc cần tác giả quyết định vào một phụ lục ngắn.

Với dàn ý tiếng Việt, sau khi cấu trúc đã đúng phải có một lượt làm sạch ngôn ngữ story-facing bằng `novelos-vietnamese-native-prose`. Không để phần tác giả đọc bị phủ bởi jargon nội bộ như `map`, `progression`, `payoff`, `power-up`, `capability`, `phase transition` khi có cách nói tiếng Việt tự nhiên hơn. Giữ tên field/code tiếng Anh trong continuity sidecar hoặc khi tác giả đang hỏi kỹ thuật; còn phần sáng tác ưu tiên các từ như **tuyến truyện, mạch phụ, nhịp tăng trưởng, điểm hội tụ, năng lực thực dùng, bước chuyển bản chất, dư âm và hệ quả**.

## Story architecture (load on demand)

Khi tác giả yêu cầu thiết kế hoặc chẩn đoán động cơ truyện tổng thể, tuyến chính–tuyến phụ, lời hứa/payoff hay nhân quả xuyên nhiều arc, hãy đọc `references/story-architecture.md`. Chỉ nạp tài liệu này cho các tác vụ đó; không nạp mặc định khi chỉ chỉnh một node hoặc xử lý chi tiết outline cục bộ.

## Phase-scale outline engineering: avoid event-list L2

**Semantic level is the scale of change, not the amount of prose in a node.** Before drafting L2 (or an equivalent broad phase), establish the *phase map* first: a bounded stretch of lived story, its world/character state on entry, sustained pressure, how several active lines alter one another over time, what state changes on exit, and what survives into the next phase. This is a craft method, not a new software stage or chapter quota.

Work in two passes **before** committing the graph units:

1. **Map the phase**: distinguish its entry/exit state in relationships, cultivation capability, standing, geography, knowledge and independent world activity. Avoid using a famous battle, realm name, destination or canon event as the complete phase by default. A decisive one-scene pivot is still allowed when it truly changes the phase.
2. **Weave durable story engines**: identify the protagonist's pursuing/learning line, supporting actors' own initiatives, institution/faction dynamics and one or more consequences that can cross phase boundaries. Some short threads end earlier; others recur. Not every subplot is a foreshadowing device or must involve the protagonist. Give plausible elapsed development: trial, time, accumulated technique, companionship, contention, setbacks and cost. Do not compress a multi-era rise to "many years passed" in place of story design.
3. **Separate levels**: keep L2 as meaningful macro *phases* in the current scope; keep concrete incidents, single contests, craft mishaps, rescues and small closed loops as candidate L3+ units or linked story material, unless one changes the phase's state by itself. The short graph-node summary is only an index; design may remain in linked work notes/resources. Do not inflate node counts or node prose to simulate long-form substance.
4. **Use canon as anchors, not an itinerary**: retrieve approved sources and preserve source ownership while treating every canon item as optional. Invent independent plausible lines *between and alongside* known milestones. An ordered series of correct canon beats is not yet a long-form story.
5. **Diagnose before approval**: if read as a serial, does this phase offer a lived transformation rather than just "arrives → competes → leaves"? If the protagonist vanished temporarily, who continues acting? What grows through multiple tries or relationships? What is not settled by the phase's final event? If replacing the summary with a single chapter card loses almost nothing, flag **too-early chapterization** and redesign scope rather than pad with filler.

**Grain test (mandatory at L2+):** before creating a node, list the distinct line developments it organizes — each development is one braided story line's movement inside the node (a want meets resistance, a choice is made, somebody pays, something carries over), not a scene, a beat, or a chapter. If only **1 development** can be listed, the node is chapter-sized: merge it into its parent, or declare it a short milestone (`SHORT_MILESTONE`) with a structural-function reason. If **2+ developments** can be listed, each changing something the previous development did not, the node has demonstrated multi-chapter scope; attach the developments as one row per unit in the `contentJson.lineSpanEvidence` sidecar — {stableId, distinctLineDevelopments[]} — not as a field on the unit itself; the server policy reads only the sidecar and ignores a `lineSpanEvidence` field on the unit. This is a demonstration, not a quota: two developments that are really one event split in two are still chapter-sized. Do not derive nodes by carving a continuous telling into sections; derive them from the arc's causal structure (desire → pressure → turn → choice → price → carryover). Never list chapter premises, a chapter count, or a chapter list as grain evidence — that turns L2 into a chapter list.

**Counterexamples**:
- Weak L2: "A disciple is saved, joins a sect, wins a competition and travels onward." This is a checklist of outcomes.
- Better L2: "Over his first years inside the sect, the disciple earns genuine teaching and standing; friction between living transmission lines shapes friendships, debts and the decision to venture outward." Specific scenes and competitions remain available for L3+.
- Weak era jump: "After long cultivation, he reaches a far higher realm." Better: identify distinct eras/pressures and changed abilities or relationships that make that rise narratively earned, without predetermining chapter count.

**Reference-reading discipline:** when the author asks to learn from existing fiction, read direct primary narrative passages/chapters (lawfully available) and state the exact scope read. Reviews, commentary and synopsis are not substitutes. Abstract structural methods; do not transplant copyrighted wording, characters or plot arcs as canon.

These checks are **advisory craft diagnostics**, not blockers for author-controlled off-plan writing, intentionally brief openings, short arcs, or branch-specific chapterization. Use \`references/multi-level-outline-contract.md\` and \`references/story-material-enrichment-and-research.md\` for the extended contract.

## Outline node = short navigation record, not a long manuscript

Keep every `ARC_OUTLINE` node **concise**. Its value is that it is a reusable **graph index and handoff** for later outlining, chapter lists, and writing, not that it contains long narrative descriptions.

A node should hold only:
- **Short story direction:** a concise statement of the arc's direction — for example its situation, central tension, expected change, or open question, or any other content the arc's function needs. There is no fixed sentence count and no fixed list of allowed content types: length and contents follow what the node must do, not a quota. Details belong in linked children and related source owners.
- **Timeline is the graph, not node content:** each node itself is exactly one milestone in the narrative timeline. Read sequence from its actual predecessor/successor links at that level; represent finer milestones as separate nodes at the next resolution level and keep chapter packaging in a separate chapter outline. Do not store or re-narrate a nested timeline, event sequence, chapter list, before/after table, or chronological recap inside a node. New intermediate nodes may be inserted without changing canon milestones.
- **Exact navigable links:** stable ID; parent, the exact `next` outline node ID (or `null` at the single tail), and relevant outline node references, plus every canon, character, motif/resource, faction, location, event and foreshadow owner actually used via exact current owner IDs/paths. Each ordered outline sibling/document sequence has its own tail; do not automatically connect different owner documents or resolution levels with `next`. Previous is derived from the inverse pointer. NovelOS resolves owner references to graph node IDs and freshness metadata. At L2+, keep the relevant subset of parent links and add any detailed owner newly required by this refinement; do not blindly inherit all links. Never invent predecessor/successor links, duplicate canon or treat a summary as authoritative canon.
- **Missing resource:** search first. If a required character is absent, use `createEntityProposal` and wait for approval; if a required motif is absent, use `createProjectMotif` to create ACTIVE project craft material without author review. Refresh the graph before linking the outline; never leave it as an unowned name in Markdown.
- **Selective context handoff:** a few **essential** locked constraints/open questions or character-state notes that cannot be inferred safely from the links alone. No full canon recap.

**Inheritance/retrieval flow:** selected chapter → explicitly selected outline node(s) → required semantic ancestors and selectively relevant context → only canon/entity owners needed for that scene. When exact anchors are provided, never add unrelated nodes from the active outline. Read their narrow relevant sections, not the whole source library. Re-check referenced versions/freshness and remap only affected links if canon owners change. A chapter may use multiple outline nodes, and a node may guide many chapters.

**Progressive detail links:** Early L1/L2 milestones do not require exhaustive character appearance or foreshadow placement/payoff edges. These may be deferred until the last useful outline level or chapter map locates the actual participants and endpoints. If a character appearance or endpoint is concretely selected earlier, link it at that level in the same proposal. No invented appearances, premature promises, or edge quotas; current canon and applied motifs still link where truly used.

**Scope is not text length, and semantic outline level is not chapter resolution.** A concise ARC_OUTLINE node may guide one chapter or many, depending on its actual narrative change. A node that guides only one chapter must declare itself a short milestone (`SHORT_MILESTONE`) with a structural-function reason (e.g. a causal cold open or a standalone turning point); a bare one-chapter node is chapter-sized and should merge into its parent. Chapter mapping and prose remain separate artifacts. One chapter can draw on multiple outline nodes, and one outline node may guide multiple chapters. Treat an extremely narrow or repetitive node as a craft warning, never a fixed chapter-count failure.

**Per-unit refinement check:** for L2+, record `outlineUnits[].refinesFrom` to the exact current approved parent node (stable ID). The server resolves the link to the parent's current approved version; a link never pins a version. Compare the child against that parent: identify its new situation, pressure, action, choice, relationship, or consequence. If it only copies the root or lengthens the parent's summary, warn and propose a distinct causal movement. Each child node must create new value: a new situation, pressure, action, choice, relationship, consequence, or understanding that the parent does not already contain. A child that only copies or re-slices part of the parent's content — even accurately — is not a refinement; warn and propose a distinct causal movement, or merge it back into the parent. At L2+, supply line-span evidence: the distinct line developments the unit organizes (see the grain test in "Phase-scale outline engineering"), or declare the unit a short milestone (`SHORT_MILESTONE`) with a structural-function reason. The server warns when an L2+ unit has neither. Do not invent developments to satisfy a count.

**Scrum batches may be partial.** A sprint may deepen one or two selected branches or chapter cards and leave siblings for later. Do not force scenes or chapters into a node to satisfy a count.

Before setting `readyForChapterMap=true`, assess whether the *linked story material* is sufficient for useful chapter breakdown. Do not infer readiness merely from four camera beats making up one opening chapter; do not write excessive plot detail into the node to demonstrate readiness. Keep the full structural analysis transient or in smaller linked planning resources when necessary.

## Same-pass outline node and Story Graph authoring

Complete **Tìm kiếm → Đọc → Lựa chọn tài nguyên → Sáng tác node → Khai báo liên kết → Kiểm tra → Lưu proposal → Duyệt theo quyền → Xác minh Graph** for every new/revised node, in a single creative pass.

1. Read the smallest current approved parent/adjacent/resource packet. Maintain a per-unit selection ledger: `READ_ONLY` (consulted), `REFERENCED` (used to ground this node), `APPLIED` (a motif/idea/skill actually shaped it), `UNRESOLVED`. Reading a source does not automatically mean it was used.
2. Draft the short milestone and **simultaneously** declare that unit's `outlineUnits[].references[]` to the exact current canon, character, motif, idea, skill, foreshadow and other owners actually relevant. Include version/scope/role when supported. Motifs are optional, but deliberately applied motifs must be linked immediately. Never copy every link from the parent, invent a target or paste the entire canon into node prose.
3. Each L2+ child declares its **own** `outlineUnits[].refinesFrom` to the exact current approved immediate L(n-1) parent node (stable ID). The server resolves the link to the parent's current approved version; a link never pins a version. Compare actual causal subdivision, not rewritten L1 prose. Independently declare `next` successor in the active outline order (one `null` tail), and known foreshadow placement/payoff endpoints on their deepest known node.
4. Before `createOutlineProposal`, compare selected sources to declared references, target IDs and versions, GLOBAL/PROJECT scope, relation roles, duplicates, next order and parent lineage. Use `validateOutlineCandidate` on the same payload if available. Editorial thinness, ambiguity and missing creative references produce **specific advisory warnings**, not a hard gate or automatic changes to prose.
5. Only after authorized approval, reload active owners and verify the projected node-owned Graph relations using `getStoryDocument(auditGraph=true)` or the Graph audit. A saved or approved node **alone** is not complete. If a link is missing or wrong, report the exact expected/actual relation and owner-first reconciliation path; verify again after Graph refresh.

A revised parent/source version triggers targeted dependent-link rechecking, not automatic staling of the entire outline. Each branch may stop at its own depth; a short cold open may go straight to a chapter map. An author may write a chapter with no outline and later reconstruct its outline, canon and typed links from manuscript evidence.

## Chapterization identity and scale

Separate three kinds of resources before designing or repairing "a chapter list":

1. **ARC_OUTLINE**: a causally meaningful movement at the project's chosen level. In the author's L3 arc, its narrative span normally contains multiple chapters via versioned refinement links; do not manufacture a short L3 node whose entire substance is a single chapter/scene. Keep the arc owner compact, and keep chapter titles and summaries in separate chapterization resources rather than embedding them in arc text.
2. **CHAPTER_OUTLINE / chapter cards / Chapter Points**: an approved, versioned plan linked to the exact approved parent `stableId`/`sourceVersionId`; a Chapter Point is the stable identity of a chapter, not a manuscript version. Create the smallest needed approved cards through official outline proposals, validation and review, verify ACTIVE Graph links after approval, and never duplicate existing points.
3. **CHAPTER manuscripts**: RAW/EDIT/PUBLIC prose owner(s) with distinct version/source selection. `listStoryChapters` inventories manuscripts, not chapter-card completeness. A zero-result manuscript list can coexist with an approved chapter map; conversely, a RAW chapter can exist while the planned chapter list remains incomplete.

When a request concerns **chapterization**, complete the missing planning owners and their versioned links through the NovelOS content API first. When a request concerns **World Timeline**, inspect existing written chapters and provisional/settled worldDelta; do not create chapter cards to repair a read discrepancy. A mismatch between manuscript inventory, exact manuscript reads and progress is an independent read-model diagnostic, **not** by itself evidence that the outline or chapter card must be deleted/recreated or that a software PR is required. Only take a coding route when the author explicitly authorizes software work after checking the relevant live evidence. Always report which of these layers was actually completed.

## Multi-resolution outlines

Projects may work at any useful resolution. The following are examples of narrative scale, not fixed meanings of L1, L2, L3 or any other numbered level. L1 is broadest within the selected scope; each L(k+1) divides selected Lk material and adds useful story material. Each deeper level must narrow the spatial scope and narrow the number of chapters the node can produce, so that by the chapter node the context that must be read to load canon is small. The parent's canon is divided among its children, and each child adds new canon — or canon found from outside sources — to complete it further, until a coherent chapter list can be produced. Never lock a decomposition axis: the split may follow place, people, events, or any other axis the material needs. A short L2 node (short record, not short arc) is valid when it genuinely elaborates its parent, even if it describes a broad movement:

1. discovery/no outline;
2. story or part spine;
3. major phase;
4. causal arc;
5. sequence or scene chain;
6. chapter map.

Missing a level does not block writing. Lower levels elaborate higher ones; if detail exposes a weak higher-level assumption, revise the projection instead of bending character or causality. Chapter counts and cards are working projections, not quotas or permission gates.

Before proposing the next level, compare every child to its exact approved parent. Name the portion decomposed and the new value it adds — for example a new situation, relationship, pressure, choice, consequence, or understanding the parent does not already contain. A child that only copies or re-slices part of the parent's content — even accurately — is not a refinement: flag it for author review and propose a distinct causal movement, or merge it back into the parent. Do not reject a whole level based on node length, count, or a presumed fixed role for that number.

## Rolling Scrum delivery: outline a stretch, then write chapters

**Default for all long-form NovelOS authoring, not an optional tactic:** keep the high-level story direction broad, refine only the near-term branch enough to write, release chapters, then extend the outline ahead of prose again. Do **not** finish the entire multi-level outline or all sibling arcs before delivering the first chapters. Use a waterfall/full-outline pass only when the author explicitly asks for one, or when a documented canon/continuity dependency truly requires the wider plan.

- **L1 and L2 are the broad coverage exception:** cover the selected story scope well enough to orient long-range causality, world changes, and major promises. L2 divides and enriches L1; it does not have to be named "major phases" or satisfy a fixed content template. Broad coverage is not micro-level commitment: do not predetermine chapter counts, rigid dates, intervening milestones, or scene choreography.
- **From L3 onward, work depth-first in small batches:** select only the first 1–2 not-yet-refined sibling arcs in story order, then refine the first selected branch one level at a time. Reassess semantic sufficiency after each level. If this branch is ready for a chapter map, stop refining it and package the first useful 1–2 chapter cards; do not force another level or complete remaining siblings first.
- **Write early and maintain a rolling lead:** when the author wants outline-first work, build enough causally connected material to support the next stretch and replenish it when useful. If the author wants a chapter now, write a reviewable chapter even when there is no outline or canon yet; mark missing context unverified.
- **Alternate continuously:** short outline batch → chapter map/cards → chapter draft/review → continuity/world-state update → targeted outline refresh → next chapter batch. Re-plan against actual events written and new authorized source changes, preserving flexible intermediate arcs. Distinguish planning coverage, approved chapter maps, and completed manuscript; they are not interchangeable completion metrics.
- **Preserve scope and freedom:** never pad chapters, require complete level coverage, or treat the buffer as a scheduled chapter count. Keep unrefined siblings as backlog.
- **Preserve authority:** this is creative delivery guidance. Current owner/version identity and review permissions remain binding. Missing creative lineage is a warning; do not claim it verified. The author still decides whether AI may approve a particular proposal/session.

This makes **L1–L2 broad, L3+ selective, and chapters early** the normal operating pattern. A partial but usable deep branch is preferable to a fully elaborated, unwritten novel.

This is a scheduling/traversal rule, not an approval shortcut. Provisional descendants may support continued planning inside an authorized run, but approval/promotion still follows the existing NovelOS author-consent and review-permission flow.

When materializing hierarchy, inheritance, sibling order, or review state, load `references/multi-level-outline-contract.md`.

## Workflow

If the causal route is not yet chosen and the assignment is a new long-form
outline, zero rebuild, major phase/arc opening, or a state with several plausible
futures, run `../living-outline-generation/SKILL.md` first. Begin this workflow
only after the author selects one non-canon candidate. If the author already
locked the route, skip generation and continue directly here.

### 1. Define the assignment

State the unit being changed, reader promise, spoiler boundary, hard constraints, and what remains generative. If the premise itself is being rebuilt, load `references/concept-reset-snowflake.md`.

### 2. Build the story engine

Write one compact engine:

- who wants what now;
- what pressure prevents it;
- what recurring choice or contradiction creates episodes;
- what makes success costly;
- what question or promise keeps the reader moving.

If this needs a formal source-to-outline pass, load `references/source-to-outline-workflow.md`.

### 3. Design promises and pull

Track story, emotional, progression, mystery, relationship, and spectacle promises only when relevant. Every major promise needs at least one near-term signal and a plausible later payoff path.

Use:

- `references/attractiveness-standard.md` for selection between viable ideas;
- `references/reader-pull-motif-library.md` for abstract hook and payoff tools;
- `references/xianxia-reader-patterns.md` for genre-facing serial patterns;
- `references/xianxia-lived-history-motif-bank.md` when societies, routes, homes, factions, returns, or small communities without strong formal courts/policing feel uninhabited.

Motifs are diagnostic options, never quotas. Approved casebooks may retain names
and recognizable scenes as research evidence, but generated story material must
not transplant those scenes, distinctive sequences, characters, systems, or
signature wording.

### 4. Form causal units

For every phase/arc/sequence, record only what earns its place:

- entry state and near desire;
- opposition and competing interests;
- decisive action or choice;
- irreversible price, reveal, or relationship change;
- carryover that causes the next unit.

Travel, work, recovery, waiting, domestic life, and conversation are valid units when they alter knowledge, agency, relationship, resources, or future choice. Combat and breakthrough are not mandatory beats.

### 5. Integrate world, cast, and progression

Check that:

- supporting characters retain independent stakes and can alter outcomes;
- the world moves when the protagonist is absent;
- places differ through material life, routes, institutions, risks, and habits rather than labels alone;
- progression changes capability, choice, social position, exposure, or cost;
- important events create visible mid-range or wide consequences;
- knowledge and reveal access remain inside the current owner contract.

For targeted problems, load only the relevant reference:

- `references/nonhuman-society-and-contested-remains-adventures.md`;
- `references/tiancan-tudou-fourworks-serial-architecture.md`;
- `references/chendong-trilogy-deep-time-mystery-architecture.md`;
- `references/xianxia-source-pattern-cards.md`;
- `references/case-study-nezha-wushuang-lianhuo-fentian-story-anatomy.md`.

When external works are used as evidence, always load
`references/recognizable-plot-prose-study-protocol.md`. For the author-approved
13-work corpus, route by the actual outline problem:

- rule-driven otherworld, corruption, nonhuman society, unstable identity →
  `references/comparative-casebook-void-rule-worlds.md`;
- lived cultivation civilization, sect, academy, state, clan, resource society →
  `references/comparative-casebook-cultivation-civilizations.md`;
- living-seed progression, deep time, ruined epochs, world hierarchy, cosmic
  convergence → `references/comparative-casebook-primordial-cosmologies.md`.

Do not load all three by default. A casebook provides traceable evidence and
contrast; it does not supply ready-made events.

Case studies describe transferable structure. They do not authorize imitation or become project canon.

### 6. Review without turning review into a gate

Load `references/outline-quality-gates.md` for a full audit. At minimum verify:

- assess departures from canon as optional editorial context only; flag actual internal causality, POV or continuity problems separately, never because a canon label says required;
- no forced action used only to rescue the old plan;
- reader pull and payoff are stronger after the change;
- repeated arc geometry, rescue pattern, reveal device, or progression loop is controlled;
- the protagonist keeps decisive agency without making the ensemble inert;
- later work has a concrete causal handoff.

`DRAFT`, `REVIEW`, `READY`, `CLEAN`, `PASS`, and `APPROVED` communicate confidence. They are not permission to create. Hard-stop only for genuine technical or data-safety conditions such as unreadable schema, invalid target path, unresolved source ownership/freshness conflict that risks an incorrect write, or stale write that risks overwriting newer source.

### 7. Write back and synchronize

Place accepted outline changes in the correct project owner, not in this skill or runtime memory. Use `../project-source-management/SKILL.md`, synchronize NovelOS, re-index generated state, and report unresolved warnings separately from completed source changes.

## Research and provenance

When project source is not enough to make a setting feel lived-in, and public web research is available and not prohibited by the author, do a bounded research pass before inventing from scratch. Research mechanisms rather than plots: historical institutions, apprenticeship, guilds, trade routes, taxation, frontier settlement, military logistics, refugee movement, local religion, household economy, craft production, urban life, disease control, siege supply, or other real-world analogues relevant to the story problem.

External research is **advisory material only**. It never overrides NovelOS owners, never becomes canon by itself, and must be transformed into world-native causes, constraints, habits, institutions, and choices rather than copied names, scenes, or distinctive story sequences. Prefer reliable primary/secondary sources and more than one source when a factual claim is contested or materially important.

For external research or pattern extraction, load`references/recognizable-plot-prose-study-protocol.md` and
`references/research-provenance.md`. Keep recognizable plot evidence and prose
observations in the research layer, derive reusable mechanisms without copying
passages, keep attribution outside canon, and treat all research notes as
advisory until the author accepts a source change.

## Completion check

The task is complete when:

- the outline change is source-backed and causally usable;
- every L2+ unit has passed the grain test (2+ distinct line developments, or a declared SHORT_MILESTONE with a structural-function reason);
- hard facts remain in owners rather than skills;
- optional references were loaded only for the problem they solve;
- warnings are distinguished from true blockers;
- accepted source changes are synchronized and verifiable by the next NovelOS task.

## Progressive graph handoff (mandatory for L2+)

Follow [Progressive Graph Authoring](../../docs/architecture/progressive-graph-authoring-contract.md). A descendant reads the selected current APPROVED immediate parent plus a bounded adjacent context packet, adds genuinely NEW causal and creative material, then declares its OWN exact direct references to every source it actually uses (including parent-linked canon/motifs); never mass-inherit unrelated sources. The last child under L1-A must pass real state/consequences to the first child under L1-B. Use next only for legal ordered sequences, otherwise record cross-owner handoff evidence pending supported typed bridge. For chapters include stable chapter owner/version, relevant character projections and checked open foreshadow threads; do not confuse provisional with settled state.
