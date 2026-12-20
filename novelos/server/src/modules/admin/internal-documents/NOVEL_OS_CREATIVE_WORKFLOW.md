# NovelOS — Flow sáng tác hiện tại

> Tài liệu nội bộ. Mô tả workflow đang tồn tại trong source hiện tại; không phải proposal thay thế pipeline.

## 1. Nguyên tắc điều khiển

NovelOS tách rõ **quyền tự do của tác giả** và **workflow bắt buộc cho AI**. Tác giả luôn có thể viết tay/freeform, kể cả khi chưa có outline, chapter list hoặc chapter plan. Với nội dung do AI sinh, NovelOS phải chuẩn bị context và giữ provenance/freshness trước khi persist.

Planning artifact là công cụ định hướng, không phải permission gate. Review là surface audit/edit/rollback, không phải cửa bắt buộc phải PASS mới được tiếp tục sáng tác.

## 2. Từ ý tưởng đến prose

Flow độ phân giải hiện tại có thể đi theo:

`Idea → Blueprint → Level 1 → Level 2 → Level 3 → Chapter list/card → Scene → Beat → Prose`

Các tầng sau mở rộng tầng trước. Nếu lỗi thuộc premise/phase/arc, sửa tại tầng owner rồi regenerate downstream thay vì vá hàng loạt ở prose. Tác giả có thể bỏ qua hoặc quay lại tầng planning khi cần.

NovelOS hỗ trợ hai mode quan trọng:

- `EXISTING_FREEFORM`: prose cũ là bằng chứng chính để tái dựng foundation còn thiếu; phải tách explicit fact, strong inference và proposal.
- `APPROVED_PARENT_REQUIRED`: AI chỉ tạo level kế tiếp từ parent current/Approved. Quyền approve do tác giả cấp theo phiên cho phép AI approve đúng proposal hiện tại rồi tiếp tục; không cho phép dùng artifact pending, nhảy level hoặc bỏ qua validation.

## 3. Chuẩn bị task AI

Trước task story, runtime sync source và dựng Context Package. Context Compiler chọn working set theo task profile, chapter/range, graph envelope, source ownership, knowledge version, writing facets, recent prose và writing memory.

Các nguyên tắc quan trọng:

- filesystem project là source of truth;
- `.novelos/` là runtime projection/cache/state, không phải canon thứ hai;
- context có source hash + `knowledgeVersion`;
- context stale phải được rebuild/rebase thay vì tiếp tục dựa trên dữ liệu cũ;
- chapter card/outline là candidate envelope, usage cuối chỉ được xác nhận từ prose thực sự đã viết.

## 4. Flow viết một chương bằng AI

Pipeline hiện tại là:

`Scene Planner → Writer → Critic → Reviser → Writing Eval → Delta → Settle`

Đây là pipeline cần được giữ nguyên. Các cải tiến bổ sung không được chèn thêm một agent bắt buộc làm thay đổi quyền điều khiển hoặc biến review thành gate.

Scene/Beat giúp tăng độ phân giải trước prose, nhưng thiếu scene plan chỉ là workflow warning. Critic phải tìm lỗi thật trước; Reviser sửa trong phạm vi yêu cầu; Writing Eval ghi tín hiệu craft để có thể học lại qua writing memory.

Skill mapping không tạo pipeline thứ hai. Critic gọi specialist ở mode
`DIAGNOSE`; Reviser gọi specialist ở mode `REWRITE`. Vietnamese quality là
capability bên trong hai stage này, không phải agent stage độc lập.

## 5. Delta và settlement

AI không được tự ý biến output thành canon/runtime truth. Sau khi prose/source đã thay đổi, task tạo `delta.json` rồi đi qua `task settle`.

Với `write_chapter`, narrative delta hiện có:

- chapter + summary;
- `nodeUsage` cho outline/canon node thực sự dùng;
- `currentStatePatch`;
- temporal `facts`;
- `hookOps`.

Settlement kiểm tra freshness, node usage, rewrite semantics và chạy trong runtime transaction. Sau đó NovelOS rebuild index/story graph, cập nhật narrative projections và snapshot.

Context Compile, Delta, Settle, snapshot/rewind, graph rebuild và projection
rebuild đều do runtime sở hữu; skill không được thay thế các trách nhiệm này.

## 6. Continuity state

Runtime continuity gồm tối thiểu:

- current narrative state;
- chapter summaries;
- temporal facts;
- open/resolved hooks;
- chapter-node usage;
- pre/post chapter snapshots;
- task memory + decision ledger + writing memory.

Các projection này hỗ trợ context và audit. Chúng không có quyền cao hơn owner source/prose CURRENT.

## 7. Rewrite và rewind

`prose_revise` mặc định là `prose_only`. Nếu sửa một chương đã settle làm thay đổi event/fact/hook, task phải dùng `rewrite.mode = continuity`. NovelOS chỉ cho continuity rewrite khi có pre-chapter snapshot, rewind về trước chương đích trong cùng transaction, apply narrative mới và invalidate/prune state downstream.

Không sửa lịch sử continuity bằng patch tay để né rewind.

## 8. Các bổ sung bù khoảng trống — không thay workflow

### 8.1 Evidence-backed fact settlement

Khi AI đề xuất fact mới từ prose, fact nên mang evidence/provenance đủ để truy ngược, ví dụ chapter/source path và đoạn bằng chứng. Evidence là metadata hỗ trợ settlement/audit; nó **không tạo một bước agent mới** và không tự nâng confidence của model thành canon. Nếu claim chưa có bằng chứng đủ rõ, giữ nó ở mức inference/proposal thay vì khẳng định hard fact.

Runtime hiện đã giữ các field bổ sung trên fact khi settlement, nên extension này tương thích ngược với shape fact cũ. Không ép backfill toàn bộ fact lịch sử chỉ để đạt schema mới.

### 8.2 Narrative-debt awareness

Narrative debt được dùng như **diagnostic editorial signal**, không phải ledger canon mới và không phải gate. Nó mở rộng cách nhìn từ foreshadowing sang các nghĩa vụ kể chuyện như lời hứa nhân vật, tension quan hệ, subplot ngủ lâu, setup chưa payoff hoặc câu hỏi thế giới còn treo.

Ở giai đoạn review/planning, NovelOS có thể cảnh báo debt già/đáng chú ý dựa trên hook, outline, story graph và prose hiện có. Tác giả quyết định giữ, trả, đổi hoặc bỏ debt. Không dùng quota kiểu “N chương phải payoff”, không tự resolve hook và không khóa Writer.

## 9. Những thứ cố ý không đưa vào

Để bảo toàn workflow hiện tại, NovelOS không thêm:

- Observer/Reflector như một stage bắt buộc giữa Writer và Settle;
- event-sourcing mới thay cho source + snapshot/settlement hiện có;
- vector DB/RAG thứ hai cạnh Story Graph chỉ vì repo tham khảo dùng;
- reviewer-agent swarm;
- quota cứng về hook/payoff/reader-pull;
- RabbitMQ/billing/RBAC/model marketplace vào core creative engine;
- auto-publish platform-specific làm core workflow.

## 10. Definition of done cho một chapter AI

Một chapter có thể tiếp tục qua workflow khi prose đã được tạo/review theo nhu cầu tác giả và delta có thể settle an toàn. Technical/data-safety issue như stale context hoặc continuity rewrite thiếu snapshot có thể block. Planning readiness/craft recommendation chỉ tạo warning.

Sau settlement, nguồn hiện tại + projection mới + provenance phải đồng bộ đủ để Context Compiler chuẩn bị task kế tiếp mà không dựa vào chat history như nguồn sự thật.
