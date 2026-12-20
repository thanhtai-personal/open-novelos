# 6. Local, Cloud, GitHub và Notion

Local Workspace, Cloud Project và GitHub Repository là các nguồn làm việc riêng, chỉ hội tụ khi tác giả chủ động preview rồi chạy sync. Notion là một hosted provider bổ sung, đồng bộ hai chiều với Cloud Project qua root page được tác giả chọn; hệ thống không tự đồng bộ nền.

```mermaid
flowchart LR
  L[(Local folder<br/>Markdown/JSON)] --> SC[Scan + content hash]
  C[(Cloud project<br/>Postgres)] --> SS[Snapshot + revision]
  G[(GitHub repository<br/>cùng file như Local)] --> GS[Tree + blob SHA + manifest]
  N[(Notion root page<br/>child pages)] --> NS[Block content + sync markers]
  M[Local sync registry<br/>syncId/baseHash/revision] --> P[Three-way sync planner]
  SC --> P
  SS --> P
  P --> V[Preview actions]
  V -->|User confirms| E[Execute with optimistic concurrency]
  E -->|No conflict| WL[Write Local]
  E -->|No conflict| WC[Write Cloud]
  E -->|Both/target/deletion changed| X[Conflict inbox]
  X -->|Use Local / Use Cloud / Merge / Skip| E
  WC --> K[Commit knowledgeVersion]
  E --> M
  SS --> GP[GitHub sync preview]
  GS --> GP
  GP -->|Author confirms| GC[One Git commit + guarded ref update]
  GP -->|No direct write capability| H[Plugin handoff]
  H --> GM[GitHub MCP owned by Author]
  GM --> G
  SS --> NP[Notion sync preview]
  NS --> NP
  NP -->|Author confirms| NC[Cloud ↔ Notion sync]
  NC --> N
```

## Nguồn lưu trữ và hosted providers

| Thuộc tính | Local | Cloud | GitHub | Notion |
| --- | --- | --- | --- |
| Nơi lưu | Thư mục người dùng cấp qua File System Access API | Supabase/Postgres qua Nest API | Repository/branch/path do Author chọn | Một root page được chọn; mỗi NovelOS record là child page |
| Điều kiện | Chromium + HTTPS + quyền đọc/ghi thư mục | Session NovelOS và quyền project | Kết nối GitHub cấp Author; repo đã bind với project | Kết nối Notion cấp Author; project đã bind với page được chia sẻ |
| Định danh | `workspaceId`, file metadata `syncId` | project ID/sync ID và record `syncId` | repository ID + branch + root path; `sourceRef` và metadata giữ nguyên | Project/record `syncId` trong marker; page ID ở manifest |
| Version | File Raw/Draft/Ready và local metadata | Record version + revision + project `knowledgeVersion` | Git commit SHA + blob SHA + manifest NovelOS | Notion `last_edited_time` + sync manifest; không có lịch sử version NovelOS riêng |
| Offline | Có thể làm việc với file đã cấp quyền | Cần mạng/session | Cần mạng và GitHub hoặc GitHub MCP | Cần mạng và Notion OAuth |
| Tự đồng bộ | Không | Không | Không | Không |

Một Local Workspace chỉ bind với một Cloud project. Nếu registry đã có `remoteProjectId` khác, hệ thống dừng thay vì đổi đích âm thầm.

Một Cloud Project chỉ bind với một `repository + branch + rootPath` tại một thời điểm. Author phải chọn repository rõ ràng trên màn hình **GitHub MCP**. Đổi repository, branch hoặc root path là rebind có xác nhận; hệ thống không tự suy ra đích từ tên project.

## Editor theo từng luồng

| Luồng | Nơi chỉnh sửa | Cách đưa thay đổi vào Cloud |
| --- | --- | --- |
| Local | Editor trong Local Workspace, ghi file ở thư mục được cấp quyền | Preview và chạy Local ↔ Cloud theo hướng tác giả chọn |
| Cloud | Editor NovelOS ghi trực tiếp record Cloud theo revision; `ARC_OUTLINE` có form sửa unit có stable ID, title, type, order, parent và typed references thay vì chỉ một Markdown file | Đây là nguồn chính mà NovelOS author MCP đọc/ghi; không phụ thuộc GitHub/Notion |
| GitHub | Mở thư mục repo/branch đã bind trong GitHub để sửa file gốc | Preview `GITHUB_TO_CLOUD`, xử lý conflict rồi chạy import; Cloud editor vẫn là nơi authoring trực tiếp trên NovelOS |
| Notion | Mở root page đã bind trong Notion để sửa page/child pages | Preview `NOTION_TO_CLOUD`, xử lý conflict rồi chạy import; Cloud editor vẫn là nơi authoring trực tiếp trên NovelOS |

GitHub/Notion không biến thành Cloud editor nhúng bên trong NovelOS: NovelOS mở đúng editor gốc của provider và cung cấp preview/import/export. Thay đổi bên ngoài không tự ghi vào Cloud. Với AI/GPT plugin, Cloud database là nguồn dữ liệu duy nhất; muốn plugin thấy nội dung Local/GitHub/Notion thì tác giả phải nhập/chủ động đồng bộ nội dung vào Cloud trước.

## Provider abstraction và sync registry

Local, Cloud, GitHub và Notion được đăng ký như các storage provider riêng với family/capability rõ ràng. Contract [`WorkspaceStorageRecord`](../../shared/story-markdown/workspace-storage-record.d.mts) là hình dạng record chuẩn dùng chung; `CloudRecord` chỉ bổ sung các metadata bắt buộc của Cloud. Normalize/hash/identity vì thế không phụ thuộc repo file hay database record.

[`storage-provider-registry.mjs`](../../shared/story-markdown/storage-provider-registry.mjs) quản lý provider definitions và các pair adapter. Registry xác thực provider ID duy nhất, endpoint tồn tại, adapter khai báo `preview` + `execute`, và pair được cả hai provider cho phép. Composition hiện đăng ký ba edge có thật:

| Pair | Adapter hiện dùng | Ranh giới giữ riêng |
| --- | --- | --- |
| Local ↔ Cloud | `local-cloud` | File System Access, Cloud record/version API, planner ba chiều và conflict resolution |
| Cloud ↔ GitHub | `cloud-github` | OAuth GitHub, repo/branch/root binding, manifest, commit nguyên tử và plugin handoff |
| Cloud ↔ Notion | `cloud-notion` | Public OAuth theo tác giả, chọn một root page cho mỗi project, map record thành child pages và merge theo sync base |

Registry là seam điều phối, không ép provider vào một thuật toán ghi chung thiếu an toàn. Adapter tiếp tục giữ concurrency, history, transaction/batch semantics và credential boundary của host. Notion dùng OAuth public connection riêng của NovelOS; access/refresh token được mã hóa bằng AES-256-GCM, chỉ lưu trong bảng service-role và không trả về browser. Callback mặc định là `/api/v1/notion-sync/oauth/callback`; deployment cần cấu hình `NOTION_OAUTH_CLIENT_ID`, `NOTION_OAUTH_CLIENT_SECRET`, `NOTION_CREDENTIALS_ENCRYPTION_KEY`, `NOTION_OAUTH_CALLBACK_URL` và đăng ký đúng redirect URI trong Notion Developer Portal.

Mỗi Cloud project bind tường minh với một page mà tác giả đã chia sẻ qua Notion page picker. NovelOS chỉ quản lý child pages có marker sync của đúng project; page trực tiếp không có marker được đưa vào Cloud như `DOCUMENT` khi chọn hướng Notion → Cloud. Push không ghi đè page không thuộc sync base. Thay đổi hai phía sau sync base tạo conflict; xóa từ Notion/Cloud chỉ được áp dụng sau preview và chỉ xóa record đã thuộc base. SQL lease ngăn hai run đồng thời trên cùng binding.

Page do NovelOS tạo lưu identity metadata trong toggle thu gọn “NovelOS sync metadata”. Mapper hiện hỗ trợ paragraph, heading 1–3, bullet/numbered lists, to-do, code, quote và divider. Rich-text inline styling và block types có nested/unsupported content chưa round-trip; sync sẽ báo conflict nếu gặp unsupported blocks thay vì âm thầm bỏ nội dung. Cập nhật nội dung tạo child page thay thế hoàn chỉnh trước khi archive bản cũ; nếu bước archive lỗi, preview dừng vì duplicate sync ID để tránh chọn nhầm bản. Migration [`061_author_notion_sync.sql`](../../server/database/migrations/061_author_notion_sync.sql) cần được áp dụng trước khi kết nối.

Thêm provider không phải chỉ khai báo một ID: adapter phải khai báo pair, tuân thủ canonical record, implement preview/execute và có test cho concurrency, identity, conflict/delete/version semantics. Nhưng consumer dùng registry không cần tự thêm nhánh `if provider === ...` cho mỗi thao tác sync.

## Hình dạng file trên GitHub

GitHub lưu cùng hình dạng file mà Local Workspace sử dụng:

- Markdown giữ nguyên `sourceRef`, ví dụ `canon/...`, `characters/...`, `manuscript/...`, `ideas/items/...`, `motifs/...`, `skills/.../SKILL.md`.
- Mỗi project skill giữ thêm `skills/<slug>/skill.index.json`, đúng tên file mà Local Workspace đang đọc.
- Project data tiếp tục là JSON dưới các path `.novelos/...` đã được allowlist.
- Metadata định danh của Markdown nằm cạnh file ở `<sourceRef>.metadata`, cùng format với Local (`formatVersion`, `syncId`, reconciliation khi cần). Project data JSON dưới `.novelos/...` giữ đúng file Local và lấy identity từ manifest/deterministic path, không tạo sidecar thừa.
- `.novelos/github-sync-manifest.json` là inventory máy đọc gồm `syncId`, loại record, hash và commit/base đã sync; nó không thay thế nội dung nguồn.
- Không đưa token, API key, session, file trash, build output hoặc dữ liệu ngoài allowlist vào repository.

Vì file GitHub và Local giống nhau, một clone hợp lệ có thể được chọn làm Local Workspace. Registry của từng endpoint vẫn độc lập để không giả vờ rằng clone, Cloud và repository đã tự hội tụ.

## Preview và thực thi

1. Đọc cloud snapshot, scan local files và registry.
2. Gán/khôi phục `syncId`; sourceRef chỉ được auto-link khi có đúng một ứng viên Cloud, duplicate syncId bị từ chối.
3. Planner ba chiều so `local.contentHash`, `cloud.contentHash` và `mapping.baseHash` theo hướng `LOCAL_TO_CLOUD`, `CLOUD_TO_LOCAL` hoặc `BIDIRECTIONAL`.
4. UI hiển thị `CREATE`, `UPDATE`, `DELETE`, `NOOP`, `SKIP`, `CONFLICT` trước khi ghi.
5. Khi Execute, hệ thống scan lại. Fingerprint khác Preview thì bắt Preview lại.
6. Cloud write dùng expected revision; Local write kiểm tra expected content. Target đổi trong lúc chạy trở thành conflict, không overwrite.
7. Mapping/base hash/revision chỉ cập nhật sau từng write thành công. Mutation Cloud được đánh dấu pending cho tới commit knowledgeVersion; lỗi giữa chừng được báo `partial`, không giả vờ atomic toàn bộ batch.

## Preview và thực thi GitHub

1. Author kết nối GitHub ở cấp tài khoản và chọn một repository mà GitHub xác nhận họ có quyền truy cập.
2. Author chọn Cloud project, branch và root path để tạo binding. Server kiểm tra lại quyền project và repository; UI không được tự khai owner/repo đáng tin cậy.
3. Preview đọc Cloud snapshot và GitHub tree/manifest tại đúng branch. So sánh `contentHash`, Cloud revision/knowledgeVersion và commit/blob SHA với base lần sync trước.
4. UI hiển thị file tạo, cập nhật, xóa, không đổi và conflict trước khi chạy. Cả Cloud lẫn GitHub cùng đổi kể từ base thì dừng, không đoán winner.
5. Với `CLOUD_TO_GITHUB`, NovelOS tạo blobs/tree/commit rồi cập nhật branch ref có điều kiện trên head SHA vừa preview. Toàn bộ batch tương ứng một Git commit; ref đổi thì trả conflict và yêu cầu preview lại.
6. Với `GITHUB_TO_CLOUD`, chỉ file có metadata/manifest hợp lệ và path allowlist mới được nhập. Cloud write dùng expected revision; sau batch thành công mới commit `knowledgeVersion`.
7. Binding chỉ cập nhật `lastSyncedCommitSha`, `lastSyncedKnowledgeVersion` và manifest base sau khi cả phía đích và commit tương ứng thành công.

GitHub REST/Git Data API là direct transport, không phải source-of-truth mới trong NovelOS. Ghi nội dung/commit cần repository permission `Contents: write`; cập nhật file phải mang SHA hiện tại và branch ref được cập nhật tuần tự/có điều kiện.

## Fallback qua NovelOS GPT Plugin và GitHub MCP

Nếu NovelOS không có khả năng direct commit — chưa kết nối GitHub, token hết hạn/bị thu hồi, repo chỉ đọc, organization chặn app, branch protection chặn ref update hoặc GitHub tạm lỗi — nút Sync trực tiếp không được giả thành công. Hệ thống tạo `GitHubSyncHandoff` có thời hạn, gắn với Author + project + binding + preview commit SHA. Handoff là one-time; rebind repository/branch/root làm handoff cũ không thể finalize.

NovelOS GPT Plugin dùng hai MCP tách biệt:

1. Gọi NovelOS MCP để lấy handoff/manifest và file cần đọc hoặc ghi.
2. Gọi GitHub MCP do chính Author cấp quyền để thao tác repository.
3. Gọi lại NovelOS MCP với kết quả gồm repo/branch/path, head/commit SHA và hash file để verify/finalize hoặc đưa dữ liệu GitHub về Cloud.

NovelOS không trả GitHub access token cho plugin và không chuyển token giữa hai MCP. Handoff không cấp quyền approve, reject hay publish. Nếu không có GitHub MCP khả dụng thì sync GitHub bị chặn; không có đường upload ZIP/PAT qua prompt.

Handoff plugin được giới hạn 2 MB và endpoint MCP có request-body ceiling riêng 2,5 MB (`MCP_JSON_BODY_LIMIT_BYTES`), trong khi các API khác vẫn giữ ceiling chung thấp hơn. Project vượt giới hạn phải dùng direct sync hoặc chia nhỏ dữ liệu ở phiên bản protocol sau; server từ chối sớm thay vì nhận một phần payload.

Khi NovelOS còn đọc được repository, server khóa handoff vào HEAD đã xác minh và kiểm tra lại commit ở HEAD. Khi direct GitHub credential/API hoàn toàn không khả dụng, handoff phân biệt `syncBaseSha` cũ với HEAD chưa xác minh; NovelOS chỉ kiểm tra payload một lần, project/binding, knowledge version, manifest, path allowlist và hash/nội dung trả về. Trong trường hợp này commit SHA là kết quả do GitHub MCP đã được chính Author cấp quyền khai báo, không phải bằng chứng mà NovelOS có thể tự đọc lại từ private repository.

## Conflict và xóa

- Conflict reasons: `BOTH_CHANGED`, `TARGET_CHANGED`, `LOCAL_DELETED`, `CLOUD_DELETED`, `UNRELATED_COPIES`.
- Author chọn `USE_LOCAL`, `USE_CLOUD`, `MERGE` hoặc `SKIP`; merge còn marker chưa giải quyết không được coi là hoàn tất.
- Force chỉ áp dụng cho sync một chiều có chủ ý. Bidirectional không force đoán winner.
- Delete Cloud là soft-delete/history-aware; delete Local chỉ nhắm file đã resolve an toàn. Không suy diễn xóa từ bản copy chưa có mapping.
- Story Graph upload theo snapshot/chunk/finalize và chỉ chạy khi policy cho phép; không chạy khi batch còn conflict/partial.
- GitHub delete chỉ xóa path do manifest NovelOS sở hữu và phải nằm trong root path đã bind. File lạ trong repository không được xóa.
- GitHub push không ghi đè path đã tồn tại nhưng chưa thuộc inventory của manifest NovelOS; Author phải đổi root/path hoặc tự reconcile collision trước.
- Protected branch, changed head, missing blob SHA và manifest khác base đều trở thành conflict/handoff; không force push.

## Ownership và quyền

Author chỉ thấy project được gán/quản lý. Admin có thể xem registry Cloud, gán owner và quyết định yêu cầu chuyển owner qua API admin; Admin vẫn dùng cùng Author sync flow khi thao tác project. Credentials AI cục bộ không được sync lên Cloud như dữ liệu truyện.

Kết nối GitHub thuộc Author, không thuộc project và không dùng chung giữa tài khoản. Binding thuộc Cloud project nhưng chỉ project owner hiện tại được tạo, đổi hoặc sync. Admin là Author đặc biệt: được dùng GitHub sync cho project mình sở hữu theo cùng contract Author; quyền Admin không tự cho phép dùng GitHub connection hoặc repository của người khác.

GitHub access/refresh token được mã hóa AES-256-GCM bằng khóa server riêng và authenticated context gắn ciphertext với đúng Author + loại access/refresh token; bảng credential chỉ cấp `service_role`, không trả token về browser/MCP/log. OAuth state dùng một lần, hết hạn ngắn và được lưu dạng hash. Disconnect xóa credential và vô hiệu hóa direct sync nhưng giữ binding/audit không chứa secret.

Production nên dùng GitHub App cài theo repository, chỉ cấp `Metadata: read` và `Contents: read/write`; user access token hết hạn được refresh/rotate ở server. Biến `GITHUB_OAUTH_SCOPES` để trống cho GitHub App; classic `repo read:user` chỉ là chế độ tương thích OAuth App cũ có quyền rộng hơn.

## Màn hình GitHub MCP

Route `/settings/github-mcp` ở shell cấp Author cung cấp:

- trạng thái kết nối GitHub và nút Connect/Reconnect/Disconnect;
- danh sách repository lấy từ GitHub theo token hiện tại, cùng lựa chọn tạo repository trong tài khoản GitHub đang kết nối;
- chọn NovelOS Cloud project, repository, branch và root path;
- quyền đọc/ghi thực tế, commit SHA/base gần nhất và lần sync cuối;
- Preview và Execute cho `CLOUD_TO_GITHUB` / `GITHUB_TO_CLOUD`;
- khi direct sync không khả dụng, lý do rõ ràng và handoff để mở NovelOS GPT Plugin.

Mọi mutation dùng session NovelOS + CSRF qua BFF. Callback GitHub là public endpoint duy nhất nhưng chỉ hoàn tất khi state one-time hợp lệ.

## Source-of-truth

- Connection/registry: [`workspace-connection.service.ts`](../../web/src/modules/workspace-sync/services/workspace-connection.service.ts)
- Planner/prepare: [`sync-planner.mjs`](../../web/src/modules/workspace-sync/domain/sync-planner.mjs), [`workspace-sync-prepare.service.ts`](../../web/src/modules/workspace-sync/services/workspace-sync-prepare.service.ts)
- Provider contract/registry: [`workspace-storage-record.d.mts`](../../shared/story-markdown/workspace-storage-record.d.mts), [`storage-provider-registry.mjs`](../../shared/story-markdown/storage-provider-registry.mjs), [`workspace-storage-provider-registry.ts`](../../web/src/modules/storage-providers/infrastructure/workspace-storage-provider-registry.ts)
- Execution/conflict: [`sync-execution.service.ts`](../../web/src/modules/workspace-sync/services/sync-execution.service.ts), [`ConflictResolver.tsx`](../../web/src/modules/workspace-sync/presentation/components/ConflictResolver.tsx)
- Cloud API: [`workspace-sync.controller.ts`](../../server/src/modules/workspace-sync/workspace-sync.controller.ts), [`workspace-sync.service.ts`](../../server/src/modules/workspace-sync/workspace-sync.service.ts)
- GitHub connection/sync: [`github-sync.module.ts`](../../server/src/modules/github-sync/github-sync.module.ts), [`github-sync.service.ts`](../../server/src/modules/github-sync/github-sync.service.ts), [`GithubMcpSettingsPage.tsx`](../../web/src/modules/github-sync/presentation/pages/GithubMcpSettingsPage.tsx)
- Kiến trúc quyết định: [ADR-002](../decisions/ADR-002-unified-source-sync-inventory.md), [ADR-003](../decisions/ADR-003-chunked-workspace-sync.md), [ADR-005](../decisions/ADR-005-versioned-cloud-story-graph-snapshots.md), [ADR-013](../decisions/ADR-013-github-as-third-author-storage.md)
