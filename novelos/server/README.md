# NovelOS Server

NestJS backend dùng chung cho NovelOS và các client publishing như Demo Story.

## Kiến trúc

```text
novelos/
├─ server/                         # backend chung
├─ src/                            # NovelOS web
└─ projects/
   └─ demo-story/
      ├─ web/                      # publishing client
      ├─ canon/
      ├─ manuscript/
      └─ ...
```

`novelos/server` được promote từ backend cũ của Demo Story để giữ backward compatibility. Auth/Supabase, reader, wallet, payment, publishing và admin APIs vẫn giữ route `/api/v1/...`. Story GPT/review/versioning được bổ sung trong cùng server, không có backend thứ hai trong project.

## Chạy local

```bash
npm install
npm run start:dev
```

Từ repo root:

```bash
npm run server:dev
```

Mặc định server chạy ở `http://localhost:3056`.

- API: `/api/v1`
- Health: `GET /api/v1/health`
- Swagger UI: `/api/docs`
- Swagger JSON: `/api/docs-json`

## Environment

Copy `.env.example` thành `.env.local`.

Tối thiểu:

```text
VITE_SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
VITE_NOVELOS_API_BASE_URL=http://localhost:3056
CORS_ALLOWED_ORIGINS=http://127.0.0.1:5656,http://localhost:5656,http://127.0.0.1:3000,http://localhost:3000
```

Author automation uses the shared MCP endpoint and NovelOS OAuth account session described below. Project-scoped GPT Open ID credentials and their REST routes are no longer exposed.

`STORY_PROJECT_ROOT`, `STORY_PROJECT_SLUG` và `STORY_PROJECT_NAME` không còn là
environment config dùng chung. Ba giá trị bắt đầu là `null`; script chỉ đọc
project từ `novelos/config/projects.json` khi truyền rõ `--project-id`, hoặc
nhận bộ `--project-root`, `--project-slug`, `--project-name`. Khi không có
tham số, script sẽ báo thiếu cấu hình thay vì tự chọn một project.

```text
HTTP_JSON_BODY_LIMIT_BYTES=512000
```

`THIEN_DAO_API_BASE_URL` và `NEST_API_BASE_URL` vẫn được đọc như alias trong giai đoạn rollout, nhưng cấu hình mới nên dùng `VITE_NOVELOS_API_BASE_URL`.

Platform AI credits dùng `AI_PLATFORM_OPENAI_API_KEY` và/hoặc `AI_PLATFORM_ANTHROPIC_API_KEY` ở server environment. Không đưa các key này vào `VITE_*`, frontend bundle, log hoặc database. BYOK chỉ gửi trong request hiện tại và không được server lưu lại. Custom OpenAI-compatible endpoint chỉ hoạt động khi hostname được allowlist chính xác qua `AI_COMPATIBLE_ALLOWED_HOSTS`; endpoint phải là HTTPS/443, DNS không được trỏ vào địa chỉ IPv4 private/special, và request được ghim vào địa chỉ public đã kiểm tra để giảm DNS rebinding. Để an toàn, để trống biến này nếu chưa có egress policy/host tin cậy.

AI platform credits còn yêu cầu migrations `025_ai_security_hardening.sql` và
`026_ai_security_admin_defense.sql` trước khi deploy API mới. Hai migration này
khóa request ID dùng một lần, giới hạn credit theo ngày, ghi audit và ngăn
caller giả mạo actor admin. Bạn phải tự chạy chúng trên database; ứng dụng
không tự động chạy migration.

## Auth

Auth hiện hữu của Demo Story được giữ nguyên và dùng chung:

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

### NovelOS for ChatGPT

ChatGPT App dùng chung gọi `POST /api/v1/mcp` bằng OAuth 2.1. Người dùng cài app
trên ChatGPT web rồi đăng nhập bằng tài khoản NovelOS; không có ZIP, token hoặc
project ID được đóng gói để tải về. Server chỉ chấp nhận Supabase OAuth access token có
`client_id`, issuer đúng project và `aud` bằng `MCP_OAUTH_AUDIENCE`; mọi project
tiếp tục được kiểm tra theo owner của tài khoản. MCP export `get_profile`,
`list_author_projects` và các focused MCP tools ánh xạ từng operation/action riêng biệt. Dispatcher operation vẫn là chi tiết nội bộ. Trong đó,
`workflowPermission` công khai `review.approve`: ChatGPT phải hỏi và nhận xác
nhận của tác giả ngay trong cuộc trò chuyện trước khi được duyệt tài liệu. Quyền
chỉ áp dụng cho project, OAuth client và phiên ChatGPT đó; server kiểm tra lại
grant khi duyệt. MCP không export quyền từ chối, công khai chương hay API admin.

Admin là một author đặc biệt nên dùng được ba tool tác giả. Các API admin vẫn là
REST API riêng và không được export qua MCP. Token OAuth có `client_id` bị chặn
khỏi toàn bộ REST API thường để không thể mở rộng quyền ngoài MCP.

Trước khi deploy, trong Supabase Dashboard:

1. Bật OAuth 2.1 Server và Dynamic Client Registration.
2. Đặt authorization/consent URL thành
   `${NOVELOS_WEB_BASE_URL}/oauth/consent`.
3. Dùng asymmetric signing key và yêu cầu user consent cho client mới.
4. Đặt `MCP_OAUTH_AUDIENCE=authenticated`, là audience mặc định của Supabase
   OAuth access token. Không cần Custom Access Token Hook.
5. Đặt `MCP_OAUTH_ALLOWED_REDIRECT_HOSTS=chatgpt.com,openai.com,grok.com,console.x.ai,claude.ai,claude.com` để consent chỉ
   chấp nhận callback của ChatGPT, Grok và Claude qua HTTPS.

Protected-resource metadata được phục vụ tại
`/.well-known/oauth-protected-resource`. Khi submit app loại **With MCP**, dùng
Universal URL `https://example.com/api/v1/mcp`. Điền token xác minh
domain do OpenAI cấp vào `OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN`; server phục vụ
giá trị đó dạng text tại `/.well-known/openai-apps-challenge`.

Các URL public bắt buộc của listing là `https://example.com`,
`/terms` và `/support`. Người dùng xem và thu hồi OAuth client trong Cài đặt tài
khoản. Không lưu token xác minh hoặc reviewer credential trong Git.

## Database

NovelOS Server nên dùng một Supabase project riêng. Publishing baseline:

```text
database/baseline.sql
```

Migration history hiện hữu và Story Workflow migration nằm trong:

```text
database/migrations/
```

Không sửa migration cũ đã apply.

### Database mới hoàn toàn

Xem plan chính xác:

```bash
npm run db:fresh:plan
```

Nếu dùng Supabase SQL Editor, sinh một bundle theo đúng thứ tự baseline → migrations:

```bash
npm run db:fresh:bundle
```

Nếu máy có `psql`, đặt `DATABASE_URL` trỏ tới **Supabase project mới** rồi:

```bash
npm run db:fresh:apply
npm run db:fresh:verify
```

Bootstrap sẽ từ chối chạy nếu target đã có các bảng NovelOS cốt lõi và không có hành vi DROP. Chi tiết ở `database/README.md`.

### Database đã tồn tại

Không dùng fresh-bootstrap. Chỉ apply migration mới theo thứ tự filename.

### Global correction learning

Luồng học từ yêu cầu sửa của tác giả yêu cầu migration
`055_global_correction_learning.sql`. Với database hiện đã chạy xong `052`, hãy
chạy lần lượt `053`, `054`, rồi `055` trước khi deploy server/web mới. Không chạy
script reset version để cài tính năng này; kho kinh nghiệm không tham chiếu và
không thay đổi version của document, entity hay Story Graph.

Mỗi lần tác giả yêu cầu AI sửa chính văn (`replace_selection` hoặc
`replace_document`), cùng một inference trả về bản sửa và một learning envelope.
NovelOS lưu prompt, phân tích và tối đa 50 thay đổi đại diện; không chép toàn bộ
bản văn sau sửa vào kho. Prompt tối đa 20.000 ký tự; mỗi trích đoạn trước/sau tối
đa 4.000 ký tự; vị trí/lý do tối đa 2.000 ký tự; JSON phân tích/thay đổi tối đa
64 KiB/256 KiB. Learning thiếu/sai định dạng vẫn được ghi trạng thái
`MISSING`/`INVALID` và không làm mất một bản sửa hợp lệ. Outbox local gửi lại
theo `(project_id, request_id)`, nên retry không tạo bản ghi trùng.

Raw experience là dữ liệu riêng tư toàn hệ thống: tác giả chỉ có API capture,
không có API list/detail. Chỉ admin đọc và tổng hợp tại
`/admin/skills/experiences`. Tổng hợp mặc định cần admin duyệt; lựa chọn
`AI_ALLOWED` chỉ cấp quyền AI tự duyệt cho đúng một synthesis run và được audit.
Đề xuất có thể tạo skill chung, tạo version mới để cải thiện skill hiện có, hoặc
ghi nhận `NO_CHANGE`. Tác giả chỉ dùng kết quả sau khi skill chung đã được xuất
bản.

Các route session-authenticated:

```text
POST /api/v1/projects/:projectId/correction-experiences/capture
GET  /api/v1/admin/correction-experiences
GET  /api/v1/admin/correction-experiences/:id
POST /api/v1/admin/correction-learning/synthesis-runs
GET  /api/v1/admin/correction-learning/synthesis-runs/:id
GET  /api/v1/admin/correction-learning/synthesis-runs/:id/proposals
POST /api/v1/admin/correction-learning/proposals/:id/review
```

`apiKey` của BYOK chỉ đi trong request tổng hợp hiện tại và không được lưu vào
run hay proposal. Input evidence được đóng băng khi tạo run; mọi nội dung trong
prompt tác giả được coi là untrusted data. Khi cải thiện skill, server kiểm tra
optimistic version trước khi append version mới; mismatch chuyển proposal sang
`CONFLICT`, không ghi đè skill đang active.

Local → Cloud sync dùng bảng staging từ migration `015_workspace_sync_chunk_uploads.sql` để nhận record lớn theo chunk. Cần chạy migration này trước khi deploy web client có chunk upload.

Story resource retrieval dùng metadata graph và review feedback từ migration
`016_story_resource_feedback.sql`. Chạy migration này trước khi deploy server có
resource API v1.4.

Unified story graph dùng projection snapshot từ migration
`017_unified_story_graph_projection.sql`. Đây là nơi lưu Cloud của graph node/edge
cũ; Local `story-graph/` vẫn là source-of-truth. Chạy migration trước khi deploy
web có graph upload.

## Story data import/resource sync

Dry-run:

```bash
npm run story:import:dry-run -- --project-id demo-story
npm run story:resources:dry-run -- --project-id demo-story
```

Apply sau khi migration đã chạy và env Supabase đã cấu hình:

```bash
npm run story:import -- --project-id demo-story
npm run story:resources:sync -- --project-id demo-story
```

Các script chỉ đọc seed Demo Story từ `novelos/config/projects.json`
khi truyền `--project-id demo-story`. Có thể override bằng các tham số
CLI `--project-root`, `--project-slug`, `--project-name`; không dùng
`STORY_PROJECT_*` làm cấu hình chung nữa.

GPT Story Actions phân biệt hai thao tác:

- `listSkills` / `listIdeas` / `listMotifs`: inventory phân trang, filter và sort;
- `searchStorySkills` / `searchIdeas` / `searchMotifs`: retrieval theo độ liên quan.
- `searchStoryKnowledge`: tìm canon/character/outline/manuscript theo `payload.query/types`, sau đó đọc owner theo ID.
- `searchStoryGraph`: truy vấn SQL phân trang trực tiếp trên ACTIVE snapshot theo `payload.query/kinds/statuses/page/pageSize`. Trả `GRAPH_NOT_SYNCHRONIZED` khi chưa có snapshot, phân biệt `NO_MATCHES`.
- Search-first, load-on-demand: tránh `list*` khi chỉ cần tìm tên hoặc từ khóa. `listSkills/listIdeas/listMotifs` nhận `payload.page/pageSize` và vẫn hỗ trợ `query.page/pageSize` cho client cũ; `listStoryChapters` dùng `query.page/pageSize`. Không kết luận tài nguyên không tồn tại chỉ vì thiếu trong trang đầu.

### Kiểm tra và phục hồi GLOBAL chapter skills

**Khôi phục tự động qua MCP (GitHub code, không thao tác trực tiếp Supabase):**
Khi `searchStorySkills` được gọi với slug chính xác của một trong ba skill
`novelos-scene-beat-planning`, `novelos-fiction-critic`,
`novelos-writing-evaluation-memory`, hoặc khi `prepareStoryContext` cần
chúng để viết chương, server có thể đăng ký lại bản GLOBAL **chỉ nếu hoàn toàn
không tồn tại bản ghi GLOBAL nào**. Nguồn là SKILL.md và skill.index.json đã
được đóng gói trong backend từ repository; server dùng kết nối hiện hữu. Không
được lấy nội dung skill từ input MCP, không tạo project mới, không đụng canon,
outline, graph hay RAW. GLOBAL skill đã có trạng thái DRAFT/DEPRECATED/ARCHIVED,
sai nguồn hoặc bị admin quản lý **không** được tự kích hoạt; cần kiểm tra thủ
công theo quy trình quản trị. Sau deploy có thể kiểm tra ba slug qua
`searchStorySkills` và `getStorySkill`, rồi gọi lại `prepareStoryContext`.


Chạy trên **đúng database đích của NovelOS API Production**; kiểm tra `NOVELOS_DATABASE_TARGET` và tên Supabase project trước khi thực hiện. Không dùng một database Supabase khác chỉ vì cùng tên workspace.

```bash
cd novelos/server
npm run story:resources:dry-run -- --chapter-skills-only
npm run story:resources:sync:chapter-skills -- --project-id demo-story
```

Sau sync, script xác minh trực tiếp các slug GLOBAL có trạng thái ACTIVE và source hash khớp; thiếu bất kỳ skill nào sẽ báo `SYNC_GLOBAL_SKILLS_VERIFY_FAILED`. Kiểm tra tiếp `searchStorySkills` với tên chính xác của `novelos-scene-beat-planning`, `novelos-fiction-critic`, `novelos-writing-evaluation-memory`, rồi thử `prepareStoryContext(chapterId=chapter-1)`. Không tự ghi hoặc duyệt RAW trong bước kiểm tra nếu chưa có nội dung hợp lệ.

Các migration `126`–`130` triển khai trigram/GIN indexes, canonical inventory view, RPC phân trang motif/chương và RPC tìm bản ghi CURRENT theo phạm vi project. **Phải chạy và xác minh toàn bộ 126–130 bằng `db:migrate` trên đúng database trước khi triển khai API mới**; nếu chưa chạy, `listIdeas`, `listMotifs`, `listStoryChapters` và `searchStoryKnowledge` có thể lỗi vì thiếu view/RPC. Không deploy code mới trước migration.

Idea và motif được dedupe theo ID canonical. Kết quả giữ riêng source status,
workflow status, provenance và usage telemetry; các tín hiệu này không đổi authority
canon/craft.

Decision feedback dùng migration `018_story_decision_feedback_telemetry.sql`:

- artifact `APPROVED`/`REJECTED` được lưu riêng cùng reason code của tác giả;
- resource đi kèm mặc định có effect `UNKNOWN`, không tự bị trừ điểm khi artifact bị từ chối;
- chỉ `POSITIVE`/`NEGATIVE` do tác giả quy kết rõ ràng mới tác động đến ranking;
- event ledger ghi retrieval, recommendation, load, apply, decision và feedback để có thể
  tổng hợp telemetry mà không biến số đếm thành canon.

Studio gửi quyết định qua RPC transaction `submit_story_review_decision`. Vì vậy phải
chạy database migration trước khi deploy server/web dùng form từ chối mới.

Khi chạy trực tiếp bằng `npm run story:*`, script tự nạp env theo thứ tự
`.env.local` → `.env.<NODE_ENV>` → `.env` của `novelos/server`. Character owner
được import thành `CHARACTER`; README/index/registry/collection trong
`characters/` được giữ riêng dưới `CHARACTER_REFERENCE` để không làm nhiễu
character entity context.

## Demo Story web

`projects/demo-story/web` gọi server này qua:

```text
VITE_NOVELOS_API_BASE_URL=http://localhost:3056
```

Alias `VITE_THIEN_DAO_API_BASE_URL` vẫn được hỗ trợ tạm thời.

## Validation

```bash
npm run lint:architecture
npm run test
npm run build
npm run release:gate:publishing
```

`release:gate:publishing` giữ contract các API cũ để việc promote server không làm mất chức năng website Demo Story.
