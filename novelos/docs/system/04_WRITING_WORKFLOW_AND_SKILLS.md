# 4. Writing workflow và skills

```mermaid
flowchart LR
  S[Canon + Story Graph + nguồn + active knowledgeVersion] --> C[Chuẩn bị context]
  K[Global / User / Project skills] --> C
  C --> T[AI task]
  T -->|Canon / outline / entity| P[Proposal]
  P --> R{Author review}
  R -->|Sửa| P2[Author revision]
  P2 --> R
  R -->|Reject| X[Giữ lịch sử, không active]
  R -->|Approve| A[Cập nhật owner theo version guard]
  A --> V[Tăng knowledgeVersion]
  T -->|Chapter prose| RAW[RAW lưu Cloud trực tiếp]
  RAW -->|Tác giả tạo / lưu| EDIT[EDIT versions]
  EDIT -->|Tác giả chọn publish| PUB[PUBLIC snapshot active]
  PUB --> I[Rà soát continuity downstream]
  V --> N[Context mới cho nhiệm vụ kế tiếp]
  I --> N
```

## Luồng chuẩn

1. NovelOS lấy active version của canon/entity/outline, `active_knowledge_version` của project và nguồn chương theo editor Active → current Public → RAW có version_number cao nhất từ đúng CHAPTER owner. Chapter list chỉ là owner index; không dùng version/status trong list để chọn chính văn.
2. Runtime tìm skill theo task/stage; tài nguyên được chọn phải nằm trong context/audit của lần chạy.
3. AI tạo proposal cho canon/outline/entity/idea theo review riêng. AI viết chương lưu RAW trực tiếp vào Cloud; RAW không tạo review và không tự phát hành.
4. Author xem diff, nguồn/skill đã dùng và cảnh báo stale để duyệt proposal. Với chương, tác giả tạo và lưu các EDIT versions từ RAW hoặc EDIT cũ; Save Edit không tự tạo version mới.
5. Approve proposal thông thường kiểm tra base version, ghi review/audit và cập nhật owner. Với chương, tác giả chọn một EDIT để publish thành PUBLIC snapshot bất biến; chỉ ACTIVE PUBLIC đi tới trang đọc. Review chương cũ không phải cổng publish.
6. Settle World State theo đúng nguồn chương đã chọn (Active → Public → RAW mới nhất). Đổi Active hoặc ACTIVE PUBLIC yêu cầu rà soát continuity downstream theo version nguồn; không tự xóa hoặc stale dàn ý, RAW hay EDIT. Lần chạy AI tiếp theo dùng nguồn chương và context mới.

Planning state (`needs_plan`, `plan_review`, `ready_to_write`, `raw_review`) là tín hiệu readiness cho UX, không phải cơ chế để AI vượt quyền Author. Import knowledge cũng chỉ tạo đề xuất cho tới khi Author lưu/duyệt.

Pipeline `write_chapter` chuẩn của runtime là: **Scene Planner → Writer → Critic → Reviser → Writing Eval → Vietnamese Final → Delta**. Tác giả có thể bỏ qua bước sáng tác tùy chọn nhưng không bỏ qua kiểm tra quyền, identity và version nguồn. World State được settle theo nguồn đã chọn của CHAPTER owner: editor Active, nếu không có thì current Public, nếu cả hai vắng thì RAW mới nhất.


## Project writing Style Profile

Gu sáng tác là phong cách viết của tác phẩm và được biểu diễn bằng resource `STYLE_PROFILE` trong thư viện Phong cách hiện hữu, không phải một cấu hình hay domain riêng. Một project chọn một Style Profile chính; có thể lưu thêm profile tham khảo hoặc profile tự xây dựng. Lựa chọn đang dùng được đánh dấu bằng metadata `activeForProject` ngay trên resource `story_styles`. API Author MCP cung cấp `listProjectStyles`, `getProjectStyle`, `selectProjectStyle` và `createProjectStyle` để GPT đọc, chọn và lưu profile trong đúng project.

Runtime ưu tiên profile project được chọn tường minh; các profile tham khảo không tự động trở thành giọng kể. Profile đã chọn được đưa vào context dùng cho các tác vụ outline/prose có yêu cầu style. Khi chưa có profile, AI bám chỉ dẫn của tác giả và giọng văn bản đã được chấp nhận, không tự chọn ngầm một profile tham khảo.

Style Profile chỉ chi phối kỹ thuật biểu đạt (giọng kể, nhịp câu, thoại, miêu tả, mức độ nội tâm, sắc thái). Nó không được ghi đè canon, nhân vật, nhân quả cảnh, cấu trúc sự kiện hoặc chỉ dẫn trực tiếp của tác giả. Mọi đề xuất thay đổi profile đi qua `review_items` với `target_type=STYLE`, lưu `proposal_json` và `base_target_revision`; profile active không đổi cho tới khi duyệt. Khi duyệt, transaction so sánh `base_target_revision` với `story_styles.sync_revision`, nếu lệch thì trả `STALE_PROPOSAL`. AI chỉ được tự duyệt khi grant `review.approve` hiện có còn hạn và đúng author/project/OAuth client/chat session; server kiểm tra lại grant trong RPC. Từ chối dùng grant `review.reject` hiện có. Không tạo permission, grant hoặc state machine riêng cho Style Profile.

Nguồn dữ liệu: bảng `story_styles`, metadata `activeForProject`; API ở `story-styles.service.ts`, `story-resources.data-access.ts` và `author-mcp-operation.service.ts`; runtime ở `story-resources.service.ts`. Năm lựa chọn mặc định được khởi tạo idempotent trong từng project như các Style Profile mẫu, không tạo một trạng thái `creativeTaste` thứ hai.

## Miêu tả có chủ đích trong bước viết chương

- GLOBAL `description-atmosphere` được định tuyến **trong Writer** khi viết chương (không tạo stage mới). Writer xác định tâm điểm của mỗi bước ngoặt, chỉ dành độ nét cao cho chi tiết làm thay đổi nguy cơ, lựa chọn, manh mối, cảm xúc hoặc định hướng hành động; phần nền được nén/lướt hoặc bỏ qua.
- Critic dùng `facet: selective_detail` để nhận diện miêu tả dàn đều, tô vẽ mọi đối tượng hoặc làm mất trọng tâm; chỉ ghi finding có đoạn văn làm bằng chứng. Reviser sửa nếu có finding thực chất; Writing Eval được phép ghi nhớ quan sát craft với evidence.
- **Không đặt quota** về độ dài/giác quan/số chi tiết. Tả dài đúng điểm nhấn là hợp lệ; tả đều cả cảnh thì không.
- Giọng u tối, nhẹ nhàng, drama, mức nhân đạo hoặc mức khốc liệt thuộc AUTHOR/PROJECT voice, **không thuộc GLOBAL skill**. Thiết lập giọng truyện riêng cho từng dự án được quản lý trong PROJECT skill của chính dự án trên NovelOS Cloud, không tạo source template trong ứng dụng cho một project người dùng cụ thể.

## Vòng đời skill

```mermaid
flowchart TB
  G[novelos/skills<br/>Global, do hệ thống quản lý]
  U[novelos/user-skills<br/>User-owned]
  P[Project skill<br/>Cloud, versioned]
  G --> R[Skill retrieval]
  U --> R
  P --> R
  R --> L[Task loadout theo stage/facet]
  P -->|create new version<br/>expectedVersion + idempotency| P
  P -->|request promotion| Q[Admin review]
  Q -->|approve riêng| G
```

- **Global skills** là năng lực dùng chung do NovelOS quản lý; không bị project ghi đè trực tiếp.
- **User skills** nằm trong vùng người dùng, tách khỏi skill sáng tác toàn cục.
- **Project skills** thuộc một project, có version/status/source hash và optimistic concurrency qua `expectedVersion`.
- Author có thể create/version/archive/request promotion trong phạm vi project. Promotion lên global là quyết định Admin riêng.
- MCP được phép thao tác project skill khi credential/use case bật quyền ghi tương ứng; MCP không có quyền duyệt promotion lên global. NovelOS Author MCP có capability `review.approve` riêng để duyệt tài liệu đang chờ, nhưng chỉ sau khi Author chủ động cấp quyền trong chính phiên hội thoại của AI agent đó; đây không phải quyền mặc định của OAuth hay quyền duyệt promotion.

## Skill hướng dẫn AI agent

Bộ skill hướng dẫn AI agent dùng NovelOS qua MCP có **một nguồn chung** tại `plugins/shared/`: `skills/<skill>/SKILL.md` là lõi luôn được nạp (≤ 9.000 ký tự), chi tiết nằm trong `references/` và chỉ đọc khi cần. Phần riêng của từng agent nằm ở `plugins/<agent>/slots/<skill>/<slot>.md`. `web/scripts/build-agent-skill-adapters.mjs` sinh ra `plugins/gpt-plus/skills`, `plugins/claude/skills` và `plugins/grok/references`, kiểm tra ngân sách kích thước và chạy trước khi đóng gói ZIP. Chỉ sửa trong `plugins/shared` hoặc `slots`, không sửa file sinh ra.

Hai tool MCP gộp giảm số lượt gọi: `submitOutlineLevel` (validate → proposal → approve khi có grant → đọc lại) và `prepareChapterWrite` (context, tiến độ và toàn văn chương trước trong một lần gọi). Mỗi bước bên trong vẫn là operation có sẵn nên quyền, grant và kiểm tra version không đổi.

Các quy ước khác để giảm chi phí lượt:

- `finalize_author_response` chỉ bắt buộc ở câu trả lời cuối của một tác vụ (câu báo kết quả hoặc dẫn dữ liệu NovelOS); câu hỏi làm rõ và cập nhật tiến độ ngắn không cần.
- `prepareChapterWrite(qualityMode=FAST)` dành cho tác giả chọn viết nhanh: bỏ Scene Plan, Critic/Reviser và Writing Eval qua `authorDirection` (vẫn được ghi nhận trên RAW); agent khai `riskSignals` từ chapter card để giữ Critic/Reviser cho chương có giao chiến, đột phá, tiết lộ, cái chết lớn, đổi POV hoặc nhảy thời gian. Mặc định là `FULL`.
- `getStoryDocument(knownVersionId)` và `prepareChapterWrite(knownPreviousVersionId)` trả `notModified=true` thay vì gửi lại nội dung khi version không đổi.

## Giao tiếp tiếng Việt với tác giả

[`novelos-vietnamese-author-conversation`](../../plugins/shared/skills/novelos-vietnamese-author-conversation/SKILL.md) là skill hướng dẫn AI agent cho lời AI nói **với tác giả** khi bàn ý tưởng, canon, dàn ý, worldbuilding, lỗi, lựa chọn và trạng thái công việc. Nó không sửa văn truyện; [`novelos-vietnamese-native-prose`](../../skills/vietnamese-native-prose/SKILL.md) vẫn phụ trách `DIAGNOSE`/`REWRITE` của prose.

Skill chỉ được dùng sau khi tác giả đồng ý. `app_users.vietnamese_author_conversation_enabled` lưu lựa chọn theo tài khoản: `NULL` là chưa trả lời, `FALSE` là từ chối, `TRUE` là bật. NovelOS chỉ mời khi chưa có lựa chọn; sau khi từ chối không hỏi lặp. Tác giả có thể chủ động bật hoặc tắt lại trong chat hoặc bằng điều khiển trong app. Nếu lượt hiện tại yêu cầu tiếng Anh, AI dùng tiếng Anh dù skill đang bật. Skill không thay quyền duyệt, nguồn canon hay các bước workflow.

Chat trong app chỉ nạp `SKILL.md` khi phiên đăng nhập trả về `TRUE` và ngôn ngữ lượt đó là tiếng Việt. Author MCP trả `authorConversation` trong context theo cùng lựa chọn; `get_profile` cho biết trạng thái đã lưu và `set_author_conversation_preference` ghi câu trả lời hoặc yêu cầu bật/tắt rõ ràng. Generic writing loadout không tự chọn skill giao tiếp này.

## Bất biến

- AI agent không tự đổi canon, active version hoặc publication state nếu tác giả chưa cấp quyền tương ứng. Quyền approve theo phiên chỉ cho phép gọi approve; mọi workflow guard vẫn bắt buộc.
- Proposal mang knowledgeVersion hiện hành; mismatch hoặc base version cũ phải báo conflict/stale.
- Với chương Cloud, RAW do AI quản lý, nhiều EDIT do tác giả quản lý và PUBLIC là snapshot do tác giả chọn. Lưu RAW không tạo review; Save Edit không sinh version mới; publish mới tạo PUBLIC và cập nhật bản đọc.
- Author MCP có approve/reject theo quyền tạm thời do tác giả cấp trong phiên. AI dùng quyền này vẫn phải duyệt từng semantic level theo thứ tự và chỉ refine parent current/Approved.
- Skill loadout và creative resources phải truy vết được; path từ caller không được dùng làm quyền hay sourceRef tùy ý.

## Source-of-truth

- Proposal/review: [`story-proposals.service.ts`](../../server/src/modules/story-workflow/story-proposals.service.ts), [`story-reviews.service.ts`](../../server/src/modules/story-workflow/story-reviews.service.ts)
- World state/downstream: [`story-world-state.service.ts`](../../server/src/modules/story-workflow/story-world-state.service.ts), [`057_story_workflow_downstream_invalidation.sql`](../../server/database/migrations/057_story_workflow_downstream_invalidation.sql)
- Chapter lifecycle: [`story-publication.service.ts`](../../server/src/modules/stories/story-publication.service.ts), [`story-context.service.ts`](../../server/src/modules/story-workflow/story-context.service.ts), [`CloudChapterLifecyclePanel.tsx`](../../web/src/modules/publishing/presentation/components/CloudChapterLifecyclePanel.tsx)
- Author proposal/review UI: [`AuthorWritingFlow.tsx`](../../web/src/modules/studio/presentation/components/AuthorWritingFlow.tsx), [`RawReviewTab.tsx`](../../web/src/modules/studio/presentation/components/tabs/RawReviewTab.tsx)
- Project skill: [`project-skills.service.ts`](../../server/src/modules/story-workflow/project-skills.service.ts), [`project-skills.data-access.ts`](../../server/src/modules/story-workflow/infrastructure/data-access/project-skills.data-access.ts)
- Sở thích giao tiếp: migration [`072_author_conversation_preference.sql`](../../server/database/migrations/072_author_conversation_preference.sql), [`auth.service.ts`](../../server/src/modules/auth/auth.service.ts), [`author-conversation.policy.ts`](../../server/src/modules/story-workflow/author-conversation.policy.ts)
- Quyết định liên quan: [ADR-006](../decisions/ADR-006-project-skill-management.md), [ADR-008](../decisions/ADR-008-mandatory-ai-story-workflow.md), [ADR-009](../decisions/ADR-009-skill-runtime-stage-boundaries.md), [ADR-012](../decisions/ADR-012-runtime-skill-workflow-contract.md)
- Quy trình đọc nhanh: [Quy trình sáng tác chuẩn](10_CREATIVE_WORKFLOW.md)

## Tạo node và liên kết Story Graph trong cùng lượt

GLOBAL NovelOS quản cách tạo node/edge, PROJECT skill bổ sung hướng dẫn riêng từng tác phẩm và được ưu tiên khi phù hợp, skill hướng dẫn AI agent chỉ hướng dẫn thao tác qua API. Quy trình: **tìm kiếm → đọc → chọn tài nguyên → sáng tác node ngắn → khai báo chính xác references/next/refinesFrom/foreshadow → kiểm tra → lưu proposal → duyệt đúng quyền → kiểm chứng Graph ACTIVE**.

Tài nguyên chỉ đọc để tham khảo không tự trở thành cạnh sử dụng. Mỗi node có danh sách liên kết độc lập, motif không bắt buộc; motif đã vận dụng cần được gắn ngay. L2 phân rã đúng L1 được duyệt, không mở rộng mô tả L1. Sau duyệt phải đối chiếu proposal với `getStoryDocument(auditGraph=true)` và Graph ACTIVE theo source/target/role/version/scope; lưu node thành công không có nghĩa là Graph đầy đủ.

Cảnh báo sáng tác và tài nguyên chưa giải quyết không chặn tác giả. Cho phép viết thẳng chương, sau đó phân tích chương để xây dựng ngược dàn ý/canon/cạnh. Cũng không ép cold open ngắn phải tăng level hay số chương; thay đổi parent/version cần audit liên kết phụ thuộc theo phạm vi thực.


## Khối văn và lượt củng cố đồ thị dữ liệu

AI viết chương theo **khối văn**: đầu phiên/dự án, AI tự đánh giá số chương nhớ chắc tối đa (theo độ dài chương và context thật, không khai khống), trừ đi 10–20 chương để lấy kích cỡ một khối, tự setup chu kỳ và đếm chương trong khối. Truyện đang dở thì suy biên khối từ lượt củng cố gần nhất, không rõ thì coi điểm hiện tại là biên và củng cố bù. Kích cỡ khối + mốc biên ghi vào project skill hiện có của truyện hoặc bản bàn giao phiên nếu có chỗ; không có chỗ lưu thì mỗi phiên setup lại và báo tác giả con số đã chọn — không tạo skill mới để lưu.

Trong khối, quy trình từng chương giữ nguyên: `worldDelta` từ prose cuối, settle World State mỗi chương, graph link khai cùng lượt (same-pass), search-first, đọc nguyên văn phần gần (sàn toàn văn chương N−1) và timeline gần nhất. Hết một khối, trước khi AI tự viết khối mới, AI quay lại củng cố đồ thị dữ liệu của khối vừa viết: đối soát timeline/world state xuyên khối; entity/quan hệ/tuyến mở chỉ từ bằng chứng prose (không từ dàn ý, không đóng phục bút chưa trả); cạnh đã xác minh còn thiếu bổ bằng `completeStoryGraphLinks` (`dryRun` trước); owner thiếu đi `createEntityProposal`/`createCanonProposal` pending, chưa duyệt không phải dữ kiện active; kiểm/sửa Character Projection bằng `inspect_character_projections`/`rebuild_character_projections` khi cần; `reconcileStoryGraph` chỉ khi tác giả cấp quyền `story.graph.reconcile`; settle `refreshExistingTimeline=true` là ghi đè, chỉ khi tác giả yêu cầu rõ. Verify bằng `searchStoryGraph`/`searchStoryKnowledge` và `getStoryDocument(auditGraph=true)` khi phù hợp, báo phần còn provisional/thiếu.

Đồ thị là projection hỗ trợ tìm kiếm, không phải nguồn thật: sai lệch sửa owner/proposal trước, không sửa graph trực tiếp; một chương một Chapter Point, không node khối, không node theo version; Character Projection materialize thành node `character-projection` trong ACTIVE Graph nhưng checkpoint timeline là authority. Khối văn là nhịp theo sức nhớ từng AI — không phải span dàn ý, scrum batch 1–2 node, quota hay cổng chặn tác giả viết thẳng; tác giả waiver/FAST thì AI bỏ lượt củng cố nhưng báo rõ đã bỏ qua, continuity provisional. Viết chương mới quản lý ngân sách context: đồ thị là bộ nhớ dài thay nạp nguyên văn hàng chục chương — tra đồ thị/timeline/projection lấy trạng thái, quan hệ, tuyến mở, đọc owner theo ID; nguyên văn khởi đầu khoảng 10 chương gần nhất khi context cho phép (sàn bắt buộc toàn văn N−1, context chật rút xuống nhưng không dưới sàn), chưa đủ thì đọc sâu theo node/tuyến/chương đồ thị chỉ ra, có lúc hết cả khối văn. Đọc xong tổng kết trạng thái cần giữ (tiền/tài nguyên, tu vi/thương tích, vị trí/thời gian, quan hệ, bí mật từng người biết, tuyến mở/phục bút, cảm xúc đang dở, giọng/nhịp) rồi nén context: bỏ chi tiết đã settle tra lại được trong đồ thị, cảnh đã khép, nhân vật không liên quan chương này để dành context cho motif/ý tưởng/canon; không bỏ thông tin chưa settle, chưa có trong đồ thị hoặc chỉ có trong prose chưa củng cố (giữ lại hoặc settle trước). Motif/ý tưởng đọc sau khi nén, chọn theo khoảng trống sáng tạo cụ thể. Nguồn quy trình: skill `novelos-chapter-continuity` (`plugins/shared/skills/novelos-chapter-continuity/references/chapter-block-graph.md`) và GLOBAL `novelos-novel-writing`.

## Vietnamese Final — bước craft cuối

Pipeline văn xuôi chỉ có một runtime: Context → Scene Planner → Writer → Critic/Reviser thật (nếu có finding) → Writing Eval → **Vietnamese Final POLISH** (chỉ với `vi`) → runtime kiểm lại ngữ nghĩa/nguồn → suy `worldDelta`/`nodeUsage` từ bản cuối → Delta → Settle trên nguồn Active/RAW mới nhất. Tiếng Anh bỏ qua Vietnamese Final. Không có quota rewrite cho Critic. Bước cuối có thể trả nguyên văn với `no_material_change`; vi phạm bất biến phải rollback, không được settle ngầm.
