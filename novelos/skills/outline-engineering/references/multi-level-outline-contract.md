# Multi-Level Outline Contract

## Numbered-level meaning

L1 is the broadest direction within the chosen scope. L(k+1) divides selected Lk nodes and adds meaningful story material. Each deeper level must narrow the spatial scope and narrow the number of chapters the node can produce, so that by the chapter node the context that must be read to load canon is small. The parent's canon is divided among its children, and each child adds new canon — or canon found from outside sources — to complete it further, until a coherent chapter list can be produced. Never lock a decomposition axis: the split may follow place, people, events, or any other axis the material needs. Numbers do not prescribe spine/phase/arc/sequence roles, prose length, node count, or chapter count. The numbered examples below are illustrations of one possible scale, not a validity test. Many concise L2 children can validly elaborate one L1 parent. Before proposing children, compare each to the exact approved parent and explain the portion refined plus the new value it adds — for example a new situation, relationship, pressure, choice, consequence, or understanding the parent does not already contain. A child that only copies or re-slices part of the parent's content — even accurately — is not a refinement: surface it for author review and propose a distinct causal movement, or merge it back into the parent, without blocking the author's chosen route.

## Cross-level source independence

`refinesFrom` connects L(n+1) to the approved **narrative parent** L(n); it does **not** restrict L(n+1) to L(n)'s canon/resource references. Read the parent's linked owners first for continuity, then selectively discover **additional CURRENT** canon, characters, factions, locations, techniques, motifs, ideas, skills and other sources that the child's newly resolved material actually uses. Declare those exact references on the child itself. Do not copy all parent links, force new child links onto the parent, or treat merely inspected/candidate resources as applied canon.

Review resource completeness **at the node's own semantic resolution**: L1 needs macro anchors, not an advance inventory of every specialist source required by L2. A missing detailed L2-only source is not an L1 defect. A required source for a concrete L1 claim still must be linked on L1.

## Mục đích

Dùng khi truyện dài/phức tạp cần nhiều độ phân giải để tránh cắt map, nén progression, làm phẳng quan hệ hoặc chapterize quá sớm. Đây là cấu trúc tùy chọn; discovery writing và outline thô vẫn hợp lệ.

## Storage contract

Mỗi `OUTLINE-NODE` có thể dùng:

- `Type/Resolution`: `spine | phase | arc | sequence | chapter-map` hoặc custom resolution;
- `Parent`: node cấp cao trực tiếp; để trống/NONE nếu là root;
- `Next`: ID node dàn ý kế tiếp trong một chuỗi của toàn bộ dàn ý hiện hành; node cuối có `null`, node trước được suy ra từ con trỏ này;
- `Summary`: capsule ngắn cho retrieval/graph;
- story/emotional/marketing promise ở spine/phase khi hữu ích;
- desire/action chain/climax/continuity ở arc/sequence khi hữu ích.

Runtime lưu `parentId` trên node con và `next` trên mỗi node dàn ý. Chuỗi `next` đi qua mọi tài liệu, parent và resolution trong dàn ý hiện hành; quan hệ cha/con vẫn phục vụ retrieval, navigation và review inheritance, không phải giấy phép sáng tác. Edge hiển thị được suy ra từ các ID trên node, không có bảng edge lưu riêng.

Hợp lệ khi:

- root arc không có parent;
- dùng custom resolution có warning;
- thiếu một tầng nhưng tầng sau vẫn tồn tại;
- chapter map tới node thô;
- tác giả viết off-plan hoặc không dùng outline.

## Node dàn ý: gọn, có liên kết, truy xuất được

**Node dàn ý không cần dài.** Node là một **điểm chỉ mục của đồ thị truyện**, giúp định hướng và lấy đúng ngữ cảnh khi làm dàn ý cấp tiếp theo, danh sách chương và bản thảo chương. Nội dung tóm tắt có thể chỉ vài câu.

Thông tin tối thiểu, khi có nguồn hợp lệ:
- **ID ổn định và hướng truyện ngắn:** ví dụ mục tiêu/xung đột, biến chuyển lớn và điều còn mở — hoặc bất kỳ nội dung nào khác mà chức năng của node cần; không có danh sách loại nội dung cố định.
- **Node chính là mốc timeline:** node không cần trường hoặc đoạn nội dung timeline riêng. Trình tự lấy từ **liên kết node trước / node sau** trong đồ thị; diễn tiến chi tiết lấy từ **danh sách node con có thứ tự** hoặc **danh sách chương** tương ứng. Có thể chèn node trung gian giữa hai mốc; không đồng nhất vị trí liền kề trong dàn ý với việc không thể có biến cố xen giữa.
- **Cầu nối:** ID node cha, node trước/sau, node con và các node liên quan; tham chiếu đúng ID, đường dẫn, phiên bản/trạng thái của canon, nhân vật, thế lực, địa điểm, pháp bảo, tu luyện và phục bút. Sử dụng thứ tự node con/chương đã có để suy ra diễn tiến; không lưu thêm bản sao timeline vào node. `refinesFrom` dùng cho liên kết khác level; `parentId` chỉ dùng trong cùng một tài liệu.
- **Ghi chú thực sự cần:** vài ràng buộc canon, năng lực và kiến thức tại thời điểm này, điều chưa xác nhận. Canon gốc vẫn nằm ở owner của nó, **không sao chép toàn bộ canon vào node**.

**Cách nạp ngữ cảnh:** chương đang viết → node dàn ý được tham chiếu → các node tổ tiên/lân cận cần thiết → truy xuất đúng canon/nhân vật liên quan bằng các cầu nối. Chỉ đọc phần nguồn cần cho quyết định đang làm; không duyệt lại toàn bộ canon. Kiểm tra phiên bản và cập nhật/remap các liên kết chịu ảnh hưởng khi canon đổi, không tự vô hiệu hóa các nhánh không liên quan.

**Phạm vi node khác độ dài node.** Một node viết rất ngắn vẫn có thể làm khung cho 5, 10 hoặc 100 chương; các con số chỉ nói về **quy mô truyện được dẫn hướng**, không phải số câu chữ của node hay hạn ngạch. Một cảnh/beat đơn lẻ không nên bị nâng thành node `ARC_OUTLINE` riêng chỉ để ánh xạ 1 node = 1 chương. Danh sách chương thuộc `CHAPTER_OUTLINE` độc lập, tham chiếu một hoặc nhiều node dàn ý thích hợp.

Khi xét đủ để ra danh sách chương, đánh giá sức sống của **tuyến truyện và các tài liệu được liên kết**, không yêu cầu viết một bản tường thuật dài vào node.

## Các độ phân giải

### 0 — Discovery writing

Chỉ giữ canon, trạng thái hiện tại và mục tiêu gần. Prose hợp lệ không bị outline hồi cứu phủ định chỉ vì trước đó chưa có plan.

### 1 — Story/Part spine

Chọn trạng thái đầu, lời hứa lớn, các chuyển pha chính, trạng thái cuối và cái giá/reveal sao cho mạch truyện lôi cuốn, nhân quả nội tại liền mạch; canon chỉ là chất liệu tùy chọn để tham khảo. Chưa chia arc/chương.

### 2 — Major phases

Cắt theo thay đổi thật của đời sống/cục diện. Mỗi phase có causal handoff; tên map không tự đủ làm ranh phase.

### 3 — Causal arcs

Mẫu kiểm:

`desire → pressure → turn → choice → price → carryover`

Không buộc arc đủ mọi ô. Arc sau phải mọc từ hậu quả/đường mở của arc trước, không từ quota đổi map.

### 4 — Sequences/scene chains

Khóa ai ở đâu, định làm gì, lực cản, hành động làm trạng thái đổi và đoạn kết đẩy sang sequence kế. Travel, chờ, chữa thương, làm nghề, sinh hoạt và đối thoại là sequence thật khi chúng đổi quan hệ, tri thức hoặc quyền lựa chọn.

### 5 — Chapter map/list

Chỉ materialize khi cần. Một chapter có thể lấy một phần sequence, cả sequence hoặc bắc cầu; không khóa số chương trước để ép sự kiện. Chapter list là working projection và thiếu nó không tự chặn viết.

## Preflight: determine the intended output level before writing

Before generating/revising an outline, infer the **semantic deliverable**, not just the number Lk, from: (1) author's explicit deliverable and scope, (2) selected current APPROVED parent and its actual resolution, (3) how much causal detail is already established, (4) whether a branch is sufficient to chapterize. Record the inferred target and next handoff in the working proposal/response. Never make the author repeat "L2 goes to L3" to force a sensible handoff.

- **L1** sets macro conflicts, promises, turning points and end-state; it is neither an itinerary nor chapter outline.
- **L2** creates sustained story movements/phase-scale causal fields: multiple independent character/faction lines, evolving progression and relationships, meaningful entry/exit changes and consequences lasting beyond one scene. A duel, rescue, clue or single site incident usually belongs **inside L3+**, not as the sole definition of a large L2 unit. L2 nodes need not each be consecutive in-story blocks; overlapping lines may coexist.
- **L3** typically decomposes selected L2 movements into connected causal arcs/episodes with specific initiative, reversals, decisions, price, subplots and payoffs. This is the **default next step after an insufficient L2**, not chapter enumeration.
- **L4+** resolves only genuinely missing sequences/beats/continuity where needed. Level labels are adaptive; do not force every branch to reach L5/L7.
- **CHAPTER_OUTLINE / chapter list** is a separate deliverable. Generate it only when explicitly requested **or** the selected branch is substantively ready for chapter mapping. Do not use "L2 completed" alone as chapter-readiness evidence. A sufficiently detailed L2 may be chapterized directly; an underspecified L3 may still require refinement.

For each Lk proposal, report briefly: `CURRENT LEVEL → TARGET RESOLUTION → NEXT OUTPUT (L{k+1} or chapter list) → WHY`. Make this a short self-check, not a lengthy explanatory essay. Validate against actual content: a list of attractive event names does not prove phase-scale L2, and verbose prose does not prove a branch is ready to chapterize.

**Failure checks before save:** `EVENT_AS_L2_PHASE` (single event masquerades as a long movement); `TOPIC_AS_STORY` (generic theme rather than causal dynamics); `MAIN_PLOT_ONLY` (side characters never initiate independent change); `TIMELINE_QUOTA` (one stage for each sequential step); `CHAPTERIZATION_TOO_EARLY`; `LEVEL_BY_LABEL_ONLY`. When present, revise or explicitly disclose the limitation before asking approval. Keep these editorial, not automatic hard blocking.

## L2 phase-map sufficiency (craft check, not a chapter-count rule)

For each L1 parent selected for refinement, first design *how the world and characters inhabit the stretch*, then choose L2 child milestones. A parent may yield one or several large L2 phases; no minimum or maximum children is implied.

For each proposed L2 phase, ask:
- **Entry/exit**: how do goal, capability, relationships, social position, local world order and open questions differ? A new location without a changed condition is not by itself a new phase.
- **Sustained life**: which developments require real time and repeated contact (learning, mentoring, rivalry, travel, building alliances, grieving, recovery, changes across generations)? Do not replace them with a sentence saying years went by.
- **Several causal lines**: whose independent decisions alter the protagonist's possibilities, and who continues living off-page? Some small episodes close; others leave debts or consequences; neither should be artificially extended.
- **Scale discrimination**: does this candidate define a period and causal field, or only one rescue, duel, workshop failure, clue or travel stop? Move the latter to L3+, a story-material owner or (when sufficient) chapter mapping without losing its source references.
- **Handoff**: what new pressure, agency or unresolved consequence makes the following phase necessary, rather than merely the next chronologically known canon beat?

An L2 graph node stays concise; its linked sources and later refinements hold the actual details. A phase need not supply a fixed chapter count, and intentionally short cold opens or pivots can remain short. Flag \`TIMELINE_ONLY\`, \`CHAPTER_SHAPED\`, \`ERA_JUMP_WITHOUT_DEVELOPMENT\` and \`SIDE_PLOTS_ONLY_AS_DECORATION\` as **editorial diagnostics**, never technical blockers. Correct parent lineage and valid Graph links are necessary for integrity but do **not** by themselves prove strong long-form plotting.

## Progressive elaboration

Khi hạ độ phân giải:

1. tầng thấp cụ thể hóa mạch đã chọn; không bắt buộc giữ chi tiết canon chưa được chọn dùng;
2. nếu chi tiết chứng minh tầng cao gượng, sửa tầng cao;
3. rà progression history, relationship history, travel/geography continuity, world autonomy và reader pull;
4. chỉ hạ thêm khi chi tiết mới giải một rủi ro thật.

## Incremental traversal

Từ L3 trở đi, mặc định triển khai theo batch sâu thay vì waterfall ngang:

1. lấy 1–2 sibling chưa xử lý đầu tiên theo story order;
2. refine riêng các node đó **mỗi lần một semantic level**;
3. sau khi hoàn thành L(n), refresh live evidence và để AI đánh giá sufficiency của chính branch đang làm;
4. chỉ tạo L(n+1) khi AI kết luận semantic resolution hiện tại chưa đủ; không đi tiếp chỉ vì `plannedResolutionDepth` từng dự báo sâu hơn;
5. branch nào `readyForChapterMap=true` thì materialize chapter map/list ngay cho branch đó;
6. sibling còn lại giữ nguyên như backlog cho batch tiếp theo.

Partial deeper coverage là trạng thái hợp lệ. Không yêu cầu mọi node của cùng một level phải có child trước khi một branch được đi sâu hơn. Tuy nhiên lineage `refinesFrom`, sibling order, canon coverage và stale invalidation vẫn phải chính xác.

Traversal này không cấp quyền approve. Proposal vẫn provisional/pending; approval/promotion vẫn đi qua author consent và permission gate hiện hữu của NovelOS.

## Review semantics

`DRAFT / REVIEW / READY / CLEAN / BLOCKED` là diagnostic. Chúng giúp báo rủi ro và mức tin cậy, không tự tước quyền viết/chapterize của tác giả. Chỉ hard-block vì an toàn dữ liệu/kỹ thuật hoặc conflict authority chưa giải được.
