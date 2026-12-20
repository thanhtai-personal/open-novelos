# NovelOS

> **Định hướng sản phẩm:** NovelOS đang xây **một vũ trụ tiểu thuyết, nơi mỗi câu chuyện là một thế giới sống**.
> Mỗi project truyện là một world boundary độc lập có canon, nhân vật, quan hệ, quy luật, lịch sử, narrative state, intent và manuscript riêng. NovelOS tồn tại để giúp thế giới đó tiếp tục phát triển qua quá trình sáng tác mà không đánh mất tính nhất quán hoặc quyền quyết định của tác giả.

Theo định hướng này, NovelOS không được xem đơn thuần là AI novel generator hay trình quản lý manuscript. AI là một worker bên trong hệ thống; story world mới là đơn vị sản phẩm trung tâm. Manuscript là phần câu chuyện độc giả đã trải nghiệm, còn canon, narrative state và author intent cùng mô tả thế giới đang là gì và có thể đi tới đâu.

NovelOS là source độc lập với website truyện. Frontend NovelOS và backend dùng chung được tách thành hai source boundary song song. Story project nằm ngoài source app; workspace **Demo Story** hiện ở `C:\DATA\truyen\demo-story` (`../../demo-story` tính từ thư mục này):

```text
novelos/
├─ web/                 # NovelOS React/TanStack Start client
│  └─ src/
├─ server/              # NovelOS NestJS API
├─ engine/              # story/runtime engine dùng chung
├─ bin/                 # CLI
├─ scripts/             # audit/parity/tooling
├─ config/              # project registry
├─ docs/                # tài liệu viết truyện, kỹ thuật, yêu cầu và ADR
└─ skills/              # NovelOS system story skills
```

`novelos/web/` là **web app NovelOS**. Không nhầm với `C:\DATA\truyen\demo-story\web\`, là website public của truyện Demo Story.

Tìm tài liệu theo chủ đề tại [mục lục NovelOS](docs/README.md); hành vi đang chạy nằm trong [bộ tài liệu hệ thống](docs/system/README.md). Quyền tác giả, thứ tự duyệt dàn ý và ba nhánh chương được mô tả tại [quy trình sáng tác chuẩn](docs/system/10_CREATIVE_WORKFLOW.md).

## Phân vai

- **NovelOS**: control plane, project registry, source sync/index, context compiler, continuity, lifecycle artifact.
- **Ollama**: inference worker cục bộ cho plan/write/critic/revise. Không tự sửa canon/source/code.
- **Codex**: development/engineering layer cho code, migration, refactor và source edit khi tác giả giao task.
- **Project truyện / story world**: world boundary và filesystem source-of-truth của một câu chuyện sống. NovelOS không giữ một bản canon bí mật khác.

## Project đầu tiên

`config/projects.json` đăng ký `demo-story` với root `../../demo-story`, trỏ tới workspace độc lập `C:\DATA\truyen\demo-story`. Manifest `novelos.json` và `.novelos/` được giữ nguyên để NovelOS nhận lại cùng workspace và dữ liệu.

```text
C:\DATA\truyen\demo-story\
├─ canon/
├─ characters/
├─ ideas/              # creative backlog; non-canon; CRUD qua NovelOS CLI
├─ writing-profile/
├─ manuscript/
│  ├─ raw/
│  ├─ drafts/
│  └─ ready/
├─ web/                 # website/publication target
└─ .novelos/            # runtime/index/state của project
```

## Chạy web NovelOS

```powershell
npm --prefix novelos/web install
npm run novelos:dev
```

Mở **`http://127.0.0.1:5656`**. NovelOS web chạy Local Mode ở cổng cố định `5656` và có thể đọc/write project filesystem qua allowlisted server functions.

NovelOS UI supports **VI / EN** switching; the choice is persisted locally and never translates project story source.


## NovelOS Server dùng chung

Backend NestJS dùng chung nằm tại `novelos/server/`. Đây là backend được promote từ server cũ của project Demo Story, nên auth/Supabase và các API publishing hiện hữu được giữ nguyên đồng thời Story GPT/Review API được đặt ở đúng NovelOS boundary.

```powershell
npm --prefix novelos/server install
npm run server:dev
```

Demo Story web cấu hình `VITE_NOVELOS_API_BASE_URL` để gọi backend chung. Project không còn sở hữu một NestJS server riêng; script `server:dev` trong project chỉ forward về `novelos/server`.

## Ollama

```powershell
ollama pull qwen3.5:9b
npm run novel:ollama
npm run novel:sync -- --force
```

Sau đó mở project Demo Story và bấm **Viết chương mới bằng Ollama**.

Studio riêng của NovelOS giữ các khu vực Source, Kế hoạch, Kho Raw, Draft/Ready, Audit, Canon Inspector, Timeline, Phục bút, Codex Jobs, Patch Review và Settings. Mỗi lần mở project có freshness gate tự sync source; nếu Codex/editor vừa đổi canon, outline, character hay manuscript thì knowledge index được cập nhật trước khi dashboard trả dữ liệu.

Raw được ghi vào `manuscript/raw/`, không ghi vào website.

## Idea management

Trong app: **Studio → Sáng tác → Ý tưởng** mở Idea Registry với tìm kiếm/lọc và CRUD (xóa mặc định = archive). UI gọi cùng NovelOS idea service; không tạo kho dữ liệu thứ hai.


Project có thể khai báo `ideas/` trong `authorityRoots`. Story Runtime phân loại đây là category `idea`: authority thấp hơn canon/outline và chỉ được ưu tiên trong `outline_edit`, `chapter_list_edit`, `audit_conflict`, `research_lookup`.

CLI:

```powershell
npm run novel -- idea list
npm run novel -- idea show --id IDEA-0001
npm run novel -- idea add --title "..." --type ARC --status CANDIDATE
npm run novel -- idea edit --id IDEA-0001 --status ADOPTED --owner-links "canon/..."
npm run novel -- idea delete --id IDEA-0001
npm run novel -- idea sync
```

`idea delete` mặc định archive; `ideas/archive/` nên nằm trong `excludedSourceRoots` để ý đã bỏ không lọt lại vào context. Idea là backlog, không phải canon.

## Đồng bộ Codex ↔ Ollama

```text
Codex sửa project source
        ↓
NovelOS sync/hash/index
        ↓
knowledgeVersion mới
        ↓
Ollama dùng context mới
        ↓
manuscript/raw/*.md
        ↓
NovelOS re-index
        ↓
Codex task kế tiếp đọc file/version mới
```

Mỗi lượt Ollama lưu trace trong `.novelos/runtime/ollama-runs/`. Raw là `pending-author-review`; không tự settle canon/narrative state.

## Scene / Beat authoring

NovelOS tách cấu trúc truyện khỏi chunk output của model:

```text
Chapter → Scene → Beat → prose chunk(s)
```

Scene plan của mỗi chương nằm tại `.novelos/plans/scenes/chapter-XXXX.json`. Editor cho phép chỉnh/reorder/lock scene và beat, theo dõi `planned / partial / satisfied / deviated`, và hiển thị **narrative cursor** mà cả AI chat lẫn Ollama writer phải tuân theo. Nút **AI chia cảnh** có thể phân rã chapter card thành scene/beat trước khi viết prose.

Một prose file không còn được xem là một scene. Nếu scene dài hơn giới hạn output, nhiều Raw segment tiếp tục cùng Scene/Beat cursor. Xem [writing workflow và skills](docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md).


## Story development workflow

NovelOS có màn hình **Hướng dẫn workflow** tại `/guide` với chuỗi chuẩn:

```text
Ý tưởng → Story Blueprint → L1 proposal → approve L1
        → L2 node mới → approve L2 → ... → approve LN
        → Danh sách chương → Scene / Beat → Raw → Approved → Public
```

Ở **Ý tưởng toàn cục**, AI tạo từng semantic level thành node riêng. Mỗi level phải được approve trước khi AI tạo level kế tiếp; proposal đang chờ không được dùng làm cha. Nếu tác giả đã cấp quyền approve trong phiên, AI có thể dùng quyền đó để approve đúng proposal rồi tiếp tục, nhưng không được bỏ qua validation hoặc nhảy cấp. Từ L3 trở đi có thể xử lý incremental depth-first theo batch 1–2 node, miễn vẫn giữ thứ tự approve trên từng nhánh.

CLI tương đương trong một project đã bootstrap:

```powershell
npm run novel -- workflow outline-from-idea --idea-id IDEA-0001
```

Xem [quy trình sáng tác chuẩn](docs/system/10_CREATIVE_WORKFLOW.md) và [writing workflow và skills](docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md).

## Thêm truyện khác

Tạo/chọn workspace riêng cho từng project, rồi thêm entry trỏ tới workspace đó trong `novelos/config/projects.json`. Source truyện không nằm lẫn trong source NovelOS.


## Data integrity / parity hardening

NovelOS hiện dùng mô hình **source CURRENT → projection có version**. `Ready` là cổng duyệt của tác giả, không được Resync tự tạo/activate. `Soạn thảo` là writing workspace duy nhất; `Tổng quan` chỉ điều phối luồng.

Các lệnh kiểm tra:

```powershell
npm run novel -- sync --force
npm run novel -- doctor
npm run novel -- doctor --fix
npm run novel -- story-search --query "Lôi Chấn Tử"
npm run novel -- audit
npm run novel -- health --force
```

`doctor` kiểm tra hội tụ giữa source/index/chapter registry/narrative state/active task/runtime transaction. Với task AI, NovelOS ghi `intent.md`, `rule-stack.yaml`, `context.json`, `context.md` và `trace.json` để có thể truy ngược dữ liệu đã đưa vào model.

Xem [PARITY_HARDENING.md](./PARITY_HARDENING.md) để biết invariant đã khóa và các gate chưa hoàn tất. Tài liệu này cố ý **không tuyên bố parity** khi chưa qua endurance test.


## Phase 2 — rewrite, recovery, semantic/style intelligence

Phase 2 bổ sung các gate mà continuity dài hơi cần trước khi gọi hệ thống đủ ổn định:

```powershell
npm run novel -- chapter history --chapter 8
npm run novel -- chapter rewrite --chapter 8 --instruction "Sửa lựa chọn cuối chương và hậu quả continuity"
npm run novel -- state rebase --approved --reason "Tác giả xác nhận canon mới vẫn tương thích prose đã settle"
npm run novel -- semantic-audit --from 1 --to 60
npm run novel -- style audit --source drafts --from 1 --to 20
npm run novel:parity:phase2
```

- Mỗi chương `write_chapter` được settle sẽ có snapshot narrative **before/after**.
- `prose_revise` mặc định là prose-only. Nếu delta đổi continuity, bắt buộc `rewrite.mode="continuity"`; NovelOS rewind về snapshot trước chương, settle lại chương đó và invalidate history của các chương phía sau cho tới khi chúng được settle lại.
- Canon/source đổi giữa đường không được tự “chấp nhận” vào narrative state. Doctor báo stale; `state rebase --approved` là author acknowledgement có receipt.
- Semantic audit rà chapter card đa chương và có thể thêm AI pass; deterministic pass vẫn chạy khi AI không khả dụng.
- Style audit tạo fingerprint và phát hiện câu/cụm lặp giữa chương, intra-chapter repetition và outlier định lượng.
- AI jobs lưu PID/instruction/attempt/recovery lineage. Job queued/running nhưng process đã chết được đánh `interrupted`, có recovery path thay vì biến mất.
- `npm run novel:parity:phase2` chạy lại Phase 1, semantic/style gates và endurance fixture 60 chapter card / 20 prose / canon edit / continuity rewrite.

Phase 2 vẫn không đồng nghĩa NovelOS đã đạt parity với bất kỳ hệ thống bên ngoài; parity chỉ được kết luận sau endurance trên **truyện thật** và workflow rewrite/recovery được dùng ổn định qua nhiều vòng sáng tác.


## NovelOS system story skills

Kỹ năng craft/process dùng chung nằm ở `skills/` và được Story Runtime nạp cho mọi project bằng virtual path `@novelos/skills/...`.

Bốn entrypoint chính:

- `skills/living-outline-generation/`: current causal state → 3–5 futures → author route selection;
- `skills/outline-engineering/`: source → outline, reader-pull motif, arc/chapterization, quality gates;
- `skills/novel-writing/`: scene, combat, đại chiến, tả cảnh, quan hệ, nội tâm, progression, intrigue, revision;
- `skills/project-source-management/`: reload owner, canon/source sync, structural move và patch discipline.

`skills/vietnamese-author-conversation/` điều chỉnh lời AI nói với tác giả sau khi tác giả đồng ý và lưu lựa chọn theo tài khoản. Skill này độc lập với `vietnamese-native-prose/` dùng để sửa văn truyện. [Tài liệu workflow và skill](docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md) mô tả điều kiện bật và cách đổi lựa chọn.

Project canon/source luôn cao quyền hơn system skill; project chỉ giữ voice,
approved examples và override đặc thù. Tác vụ sáng tác không lấy craft trực
tiếp từ Codex global skills, plugin hay marketplace ngoài repository. Skill
ngoài muốn dùng phải được thẩm định, chuyển hóa vào `novelos/skills/` hoặc một
project adapter, ghi provenance và qua audit trước. Xem
`docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md`.

## Workspace toàn cục

Màn hình ngoài project có ba khu:
- **Dự án** (`/`) — chọn truyện;
- **Kỹ năng** (`/skills`) — xem system skill, tạo/xóa user skill và biên dịch skill từ mô tả hoặc tài liệu;
- **Cài đặt** (`/settings`) — AI local-first cho tác vụ cấp workspace.

System skill ở `novelos/skills/` được bảo vệ. User skill ở `novelos/user-skills/` và được Story Runtime index bằng `@novelos/user-skills/...`.
