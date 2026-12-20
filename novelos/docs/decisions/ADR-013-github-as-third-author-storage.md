# ADR-013: GitHub là nguồn lưu trữ thứ ba có commit và MCP fallback

## Status

Accepted

## Date

2026-09-23

## Context

NovelOS đã có Local Workspace dạng file và Cloud Project dạng record/version. Author cần thêm GitHub để giữ cùng file như Local, chọn repository cụ thể và đồng bộ hai chiều. NovelOS nên tạo Git commit trực tiếp khi có quyền; nếu không, NovelOS GPT Plugin phải có thể điều phối cùng GitHub MCP mà không nhận hoặc làm lộ GitHub token.

GitHub có hai ranh giới khác nhau:

- GitHub REST/Git Data API phù hợp cho server tạo một commit nguyên tử từ nhiều file và cập nhật branch ref.
- GitHub MCP là resource server riêng, dùng GitHub credential do MCP client/Author cấp. Nó không dùng NovelOS OAuth token và NovelOS MCP không được chuyển credential sang đó.

## Decision

1. Giữ Local, Cloud và GitHub là ba nguồn độc lập; không background sync.
2. GitHub connection thuộc Author. Project binding trỏ tới đúng `repositoryId + owner/name + branch + rootPath`.
3. GitHub dùng cùng file/path/sidecar metadata như Local và có thêm `.novelos/github-sync-manifest.json` để giữ inventory/base.
4. Direct sync chạy server-side bằng GitHub API. `CLOUD_TO_GITHUB` tạo blobs, tree và một commit rồi guarded-update branch ref; `GITHUB_TO_CLOUD` validate manifest/path/hash trước khi ghi Cloud và issue `knowledgeVersion`.
5. Nếu direct capability không có, NovelOS tạo handoff có thời hạn. NovelOS GPT Plugin đọc handoff qua NovelOS MCP, thao tác repo qua GitHub MCP của Author, rồi finalize bằng SHA cùng file/manifest. Không chuyển GitHub token qua NovelOS MCP. Nếu NovelOS không thể đọc lại private repo, GitHub MCP là trust boundary do Author cấp quyền; server vẫn validate handoff/project/base/hash nhưng không tuyên bố tự xác minh commit từ GitHub.
6. NovelOS MCP vẫn chỉ xuất ba tool. GitHub sync dùng đúng một `type=githubSync` của `run_project_operation`, rồi phân nhánh `action=status|prepare|complete`. Operation `workflowPermission` được bổ sung riêng để export quyền duyệt tài liệu theo phiên (`review.approve`); handoff GitHub không cấp quyền duyệt, từ chối hoặc công khai. MCP không export quyền từ chối, công khai chương hay API admin.
7. Token GitHub mã hóa bằng AES-256-GCM với authenticated context theo Author + loại token, chỉ service role đọc; OAuth state one-time dạng hash. Log/audit chỉ giữ login/repo/commit/error code, không giữ token hoặc nội dung truyện.
8. Không force push, không xóa hoặc ghi đè path ngoài manifest NovelOS, không tự đổi repository/branch/root path và không overwrite khi head hoặc Cloud revision khác preview.

## Alternatives considered

### Lưu GitHub PAT trong browser hoặc đưa PAT vào prompt

Không chọn vì token có thể bị lộ qua JavaScript, extension, model context hoặc lịch sử hội thoại; khó thu hồi theo connection và không phù hợp với kiến trúc BFF hiện tại.

### Cho NovelOS MCP gọi GitHub MCP trực tiếp

Không chọn vì hai MCP là hai resource server có OAuth audience/credential riêng. Chuyển token giữa chúng phá isolation và làm NovelOS trở thành credential broker ngoài phạm vi.

### Commit từng file qua Contents API

Không chọn làm đường chính vì một batch tạo nhiều commit trung gian và khó giữ snapshot nhất quán. Contents API vẫn có thể dùng cho capability probe hoặc fallback giới hạn; direct batch dùng Git Data API để tạo một commit.

### Xem GitHub là backup tự động của Cloud

Không chọn vì vi phạm nguyên tắc author-controlled sync và có thể ghi/xóa repository ngoài ý muốn.

## Consequences

- Cần GitHub App OAuth và encryption key ở server. Cấu hình khuyến nghị là GitHub App cài theo repository với `Metadata: read` và `Contents: read/write`; không dùng classic `repo` scope nếu không bắt buộc bởi OAuth App cũ.
- Repository/organization/branch policy có thể làm direct sync chỉ đọc; UI phải giải thích và chuyển sang plugin handoff thay vì retry mù.
- Repo đã sync có lịch sử Git audit được, nhưng Git không thay thế Cloud record versions/knowledgeVersion.
- Một clone của repo tương thích hình dạng Local, nhưng Local registry, Cloud revision và Git commit base vẫn phải được reconcile bằng preview.
- Plugin phải được hướng dẫn dùng GitHub MCP như dependency riêng; NovelOS plugin không đóng gói GitHub credential.

## Verification contract

- Một Author không thể list/bind/sync repository bằng connection của Author khác.
- Binding luôn cần project access và repository selection rõ ràng.
- Direct push tạo đúng một commit và từ chối changed head.
- Direct pull từ chối path traversal, manifest/hash sai và changed Cloud revision.
- Token không xuất hiện trong API response, MCP result, log hoặc file GitHub.
- Khi direct write không khả dụng, response là `PLUGIN_REQUIRED` kèm handoff giới hạn; không báo sync thành công.
