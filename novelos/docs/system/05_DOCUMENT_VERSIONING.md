# 5. Quản lý phiên bản Cloud

Cloud là owner chính cho dữ liệu project. Canon, outline và entity dùng lifecycle `WORKING`/`RELEASE` bên dưới. **Nội dung chương dùng lifecycle riêng:** AI quản lý `RAW`, tác giả quản lý nhiều bản `EDIT`, và tác giả chọn một bản `EDIT` để tạo `PUBLIC` bất biến. Xem [quy trình sáng tác chuẩn](10_CREATIVE_WORKFLOW.md).

```mermaid
flowchart LR
  W[Active WORKING vN] -->|Save / sync thông thường| W
  W -->|Tác giả chọn Tạo release| R[Immutable RELEASE vN]
  R --> C[Clone thành WORKING vN+1]
  P[AI agent proposal · cùng version nền] -->|Tác giả approve| W
  R -->|Tác giả chọn khôi phục| C2[WORKING kế tiếp từ nội dung RELEASE]
  W --> G[Active Story Graph projection]
```

## Cloud document / entity

Các quy tắc trong mục này áp dụng cho document/entity thông thường; không dùng thao tác “apply proposal vào Working” cho chi tiết chương.

- Owner mới bắt đầu ở `WORKING v1`.
- Save tay, AI agent proposal được approve, hoặc Local → Cloud sync cập nhật active `WORKING` tại chỗ. Không tạo version mới chỉ vì nội dung thay đổi.
- Nút **Tạo release / Nâng version** là hành động duy nhất tạo release: nội dung working hiện tại được đóng băng thành `RELEASE vN`, rồi sao chép thành `WORKING vN+1`. Những lần save sau ghi trực tiếp vào working mới.
- Chọn khôi phục một release cũ là hành động có chủ ý: working hiện tại được giữ làm release, nội dung được chọn được clone vào working kế tiếp. Không ghi đè/xóa lịch sử.
- AI agent proposal là `PROPOSAL`, dùng cùng số version với base. Duyệt proposal áp dụng nội dung vào working hiện hành; không tự tạo release hoặc tăng số. `baseVersionId` là UUID của working; vì UUID này giữ nguyên qua save thường, backend còn chụp `base_owner_revision` và chỉ cho approve nếu `sync_revision` của owner chưa đổi.
- Mọi owner write làm các proposal đang chờ trên revision cũ thành `STALE`; proposal stale không được ép apply. Từ chối proposal không thay đổi working.
- Xóa mềm không xóa releases. Khôi phục record đã xóa sẽ tiếp tục từ working hiện hành hoặc tạo working mới từ release gần nhất.

## Cloud chapter branches

- AI lưu RAW trực tiếp; mỗi lần lưu thêm một RAW revision và đổi `current_raw_version_id`. Không tạo `PENDING_REVIEW`, không tự tạo EDIT/PUBLIC.
- Tác giả tạo EDIT từ RAW hiện tại hoặc một EDIT cũ. `base_version_id` giữ nguồn; `current_edit_version_id` chỉ EDIT mới nhất. **Save Edit** sửa đúng EDIT hiện tại với `updated_at` guard. **Create New Version** mới thêm hàng EDIT.
- Tác giả chọn bất kỳ EDIT để phát hành. RPC tạo PUBLIC snapshot, đổi `current_public_version_id` và bảng `chapters` cho trang đọc trong cùng giao dịch. PUBLIC cũ vẫn ở lịch sử. Tác giả có thể chọn lại PUBLIC cũ làm active.
- Trang quản lý phát hành liệt kê chapter owners trực tiếp từ Cloud, kể cả RAW AI chưa có `sync_id` của workspace cục bộ; từ đó mở lịch sử và thao tác EDIT/PUBLIC. Khi đổi ACTIVE PUBLIC, API trả mốc chương downstream cần rà soát continuity.
- AI agent đọc chương từ nhóm version của đúng CHAPTER owner theo thứ tự `editor Active → current Public → RAW có version_number cao nhất`. Không chọn EDIT/APPROVED mới nhất theo số. `listStoryChapters` chỉ là chỉ mục owner: `id`/`documentId` và chapter number xác định tài liệu chương, không xác định version; bỏ qua `version`/`status` trong list và đọc owner bằng `getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)`. Giữ version ID và `baseVersionId` qua mọi trang. Trang đọc chỉ dùng PUBLIC đang active.
- `APPROVED` và author `WORKING` cũ vẫn được giữ để tương thích. Chúng có thể là nguồn tạo EDIT, nhưng không còn là approval gate cho RAW mới. Phiếu review RAW cũ vẫn ở lịch sử; migration không xóa hay tự publish dữ liệu.
- [`143_chapter_content_edit_branch.sql`](../../server/database/migrations/143_chapter_content_edit_branch.sql), [`144_ai_chapter_raw_without_review.sql`](../../server/database/migrations/144_ai_chapter_raw_without_review.sql), [`145_author_chapter_edit_and_public.sql`](../../server/database/migrations/145_author_chapter_edit_and_public.sql) và [`146_author_chapter_snapshot_compatibility.sql`](../../server/database/migrations/146_author_chapter_snapshot_compatibility.sql) là migration bổ sung, không reset chapter ID. Đường phát hành từ workspace cục bộ tạo EDIT rồi PUBLIC trong cùng giao dịch; đường chọn APPROVED cũ tạo EDIT từ nội dung trên server trước khi publish. Unpublish xóa ACTIVE PUBLIC pointer cùng lúc lưu trữ bản đọc, giữ nguyên lịch sử. Các RPC ghi trực tiếp bảng reader cũ bị thu hồi quyền gọi. Chạy thử trên staging có bản sao dữ liệu và xác minh rollback trước khi áp dụng production.

### Triển khai và quay lui

1. Sao lưu `story_documents`, `story_document_versions`, `review_items`, `chapters`, `stories`, World State và Graph của project; ghi lại số hàng, các branch pointers và chapter IDs. Áp dụng 143–145 theo thứ tự trên staging sao dữ liệu.
2. Xác minh RAW cũ, APPROVED cũ, PUBLIC đang active và review cũ còn nguyên; chạy các thao tác tạo/lưu EDIT, publish một EDIT không phải mới nhất, đổi lại PUBLIC cũ, rồi so nội dung `chapters` với ACTIVE PUBLIC. Kiểm tra RAW save không thay đổi EDIT/PUBLIC và chuỗi chapter node/`next` vẫn giữ ID cũ.
3. Chỉ phát hành API/UI sau khi migration và rehearsal thành công. Nếu API mới lỗi nhưng dữ liệu chưa hỏng, quay lại bản ứng dụng cũ để đọc và giữ các bảng/cột bổ sung; tạm ngưng phát hành chương trên bản cũ vì migration 146 đã thu hồi quyền gọi các RPC ghi trực tiếp bảng reader. Không tự xóa version mới. Nếu phát hiện dữ liệu hỏng, phục hồi từ bản sao đã kiểm tra theo quy trình vận hành database, rồi đối chiếu lại pointers và bản đọc công khai trước khi mở ghi.

## Story Graph

### Một Chapter Point, một tài liệu chính văn

Chapter Point là node có danh tính duy nhất cho mỗi chương, ví dụ `CHAPTER-0001`. Chính văn là tài liệu Cloud `story_documents` (loại `CHAPTER`) liên kết qua `chapterContent.documentId`, **không tạo node đồ thị riêng**; tất cả bản RAW/EDIT/PUBLIC thuộc `story_document_versions` của document owner đó. `CHAPTER_OUTLINE` cũng không phải bản chính văn hay Chapter Point thứ hai.

Trên Chapter Point chỉ **chiếu** `activeVersionId` từ `current_author_view_version_id` (bản tác giả chọn để xem/sửa) và `publicVersionId` từ `current_public_version_id` (PUBLIC đang phát hành). Source of truth cho cả hai vẫn là `story_documents`. Chúng có thể khác nhau hoặc PUBLIC có thể null. Mở editor dùng Active, mở trang đọc dùng Public; AI tìm chính văn theo nguồn CURRENT mà backend xác nhận (thông thường PUBLIC → EDIT → RAW, ngoại lệ ACTIVE do tác giả chỉ định), giữ version ID và nguồn đọc. Việc chọn version chỉ thay provenance/metadata, không sinh node chương mới, không thay `next` và không đứt các link nhân vật/canon/dàn ý/hình chiếu.

Khi Graph cũ có `owner:document:<chapter-document-id>` hoặc `cloud-chapter:<sync-id>` trùng Chapter Point, phải reconcile các cạnh về node chương đã xác minh, không xóa lịch sử bản thảo và không tự settle/public. Migration [`151_single_chapter_point_version_links.sql`](../../server/database/migrations/151_single_chapter_point_version_links.sql) triển khai hướng này trên Cloud; chạy lại Graph trên staging và đối chiếu document/pointers ở ACTIVE snapshot mới trước khi phát hành rộng.


Story Graph UI chỉ hiển thị dữ liệu đang active; không có nút release/version upgrade cho đồ thị. Node do tài liệu sở hữu được chiếu từ active Cloud record và phải được sửa bằng editor của record đó. Node/cạnh thủ công được ghi vào active graph.

Khi tìm chapter node qua MCP, `contentVersionId` và `chapterSource` được resolve từ chapter owner hiện hành theo editor Active → current Public → RAW có version_number cao nhất; `node_id` và `next` vẫn lấy từ Graph. Nếu nhiều owner cùng một chapter number, kết quả báo `AMBIGUOUS` thay vì tự chọn một bản nội dung.

Cloud vẫn dùng snapshot bất biến nội bộ để upload/activate nguyên tử và phục hồi lỗi truyền tải. Snapshot mới do thay đổi graph không phải release của tài liệu, không được trình bày như version graph cho tác giả và không làm tăng version document/entity. `version_number` lưu trong snapshot là chi tiết nội bộ tương thích lịch sử, không phải version tác giả quản lý.

## Local và Cloud

Local chapter authoring giữ lifecycle riêng (`Raw → Draft → Ready → Active`) vì Ready là artefact của workspace cục bộ. Nó không âm thầm ghi vào Cloud. Local ↔ Cloud đồng bộ chỉ khi tác giả chủ động preview/sync; phía Cloud dùng `RAW → EDIT → PUBLIC`. GitHub và Notion là đích đồng bộ có chủ ý, không phải version owner thay thế Cloud.

## Migration và bảo toàn lịch sử

Migration [`064_unified_story_working_release_versions.sql`](../../server/database/migrations/064_unified_story_working_release_versions.sql) chuẩn hóa legacy document/entity versions, giữ lịch sử, đưa active record về một `WORKING`, giảm các proposal về đúng số base, và vô hiệu proposal không còn an toàn để approve. Proposal pending cũ bị chuyển thành `STALE` vì hệ thống cũ không lưu revision lúc tạo nên không thể chứng minh chúng còn mới. Logic owner-revision mới có regression contract test; cần chạy lại PostgreSQL fixture/rehearsal với trigger này. Migration **chưa được áp dụng lên production database**; cần rehearsal trên Supabase staging và backup/approval riêng trước khi phát hành.

Không chạy script reset version chỉ để ép giao diện về `1`: việc đó có thể tách active pointer khỏi lịch sử. Version là theo từng owner; `active_knowledge_version` là epoch toàn project và chỉ tăng khi thay đổi owner/context cần invalidation.

## AI agent / MCP contract

- Đọc `getStoryDocument` hoặc `prepareStoryContext` trước khi ghi; lấy live `baseVersionId` và `knowledgeVersion`.
- AI agent được lưu RAW trực tiếp nhưng không có quyền tạo EDIT, PUBLIC hoặc đổi ACTIVE PUBLIC. Outline/canon vẫn dùng proposal và review.
- Sau write, kiểm tra result/active owner và báo chính xác trạng thái; proposal pending không đồng nghĩa đã đổi active data.
- Không tự ý đổi working sang release, tăng số version, hoặc chuyển active release.

## Source of truth

- Cloud ordinary save / explicit release: [`064_unified_story_working_release_versions.sql`](../../server/database/migrations/064_unified_story_working_release_versions.sql)
- Cloud version API / authorization: [`workspace-record-history.service.ts`](../../server/src/modules/workspace-sync/workspace-record-history.service.ts), [`workspace-records.data-access.ts`](../../server/src/modules/workspace-sync/infrastructure/data-access/workspace-records.data-access.ts)
- Cloud graph upload and active projection: [`story-graph-sync.service.ts`](../../server/src/modules/workspace-sync/story-graph-sync.service.ts)
- Local chapter lifecycle: [`content-versions.server.ts`](../../web/src/modules/authoring/infrastructure/content-versions.server.ts)
- AI agent contract: [`novelos-author-workflow/SKILL.md`](../../plugins/shared/skills/novelos-author-workflow/SKILL.md)
