# 3. ChatGPT App / MCP OAuth

```mermaid
sequenceDiagram
  actor U as Author
  participant C as ChatGPT / Grok
  participant M as NovelOS /api/v1/mcp
  participant S as Supabase OAuth 2.1
  participant W as NovelOS /oauth/consent
  C->>M: initialize / tools/list chưa có Bearer token
  M-->>C: HTTP 401 + WWW-Authenticate (resource_metadata)
  C->>M: GET /.well-known/oauth-protected-resource
  M-->>C: resource + authorization_servers
  C->>S: Dynamic registration + Authorization Code/PKCE
  S->>W: authorization_id
  W->>U: Google Login; reviewer account có password riêng trong consent
  U->>W: Cho phép / Từ chối
  W->>S: quyết định consent
  S-->>C: code → access token có client_id
  C->>M: tools/call + Bearer token
  M->>M: issuer + audience + exp/nbf + Author + project access
  M-->>C: structured result
```

## Hợp đồng công khai

- Endpoint: `GET`, `POST`, `DELETE /api/v1/mcp`, Streamable HTTP stateless. Chưa có Bearer token hoặc token OAuth không hợp lệ trả HTTP `401` và header `WWW-Authenticate` trỏ đến protected-resource metadata; không khởi tạo anonymous MCP session. Grok chỉ nên báo connected sau khi OAuth hoàn tất.
- OAuth authorization server: Supabase OAuth 2.1; client dùng Dynamic Client Registration và PKCE.
- Protected Resource Metadata được công bố tại `/.well-known/oauth-protected-resource`.
- Consent UI: `/oauth/consent`; nếu chưa có session, người dùng thật đăng nhập Google, chỉ reviewer do admin tạo mới có thể dùng username/password ngay trên consent rồi quay về đúng `authorization_id` của yêu cầu consent. Đăng nhập không tự approve. Supabase Auth có thể tự liên kết identity OAuth có email đã xác minh trùng nhau; quyền vẫn được xét lại theo user và project.
- Redirect URI phải dùng HTTPS và thuộc allowlist `chatgpt.com`, `openai.com`, `grok.com`, `console.x.ai`, `claude.ai`, `claude.com` hoặc subdomain được cấu hình. Ví dụ Grok custom connector: `https://grok.com/connectors-oauth-exchange-code/`; kiểm tra URL callback thực tế Grok cung cấp và cập nhật allowlist môi trường khi cần. Claude custom connector dùng `https://claude.ai/api/mcp/auth_callback` và `https://claude.com/api/mcp/auth_callback`.

Các tool MCP chính gồm; trong đó có tool chuyên biệt để ChatGPT nhìn thấy quyền approve như một capability riêng:

| Tool | Chức năng |
| --- | --- |
| `get_profile` | Trả danh tính và lựa chọn giao tiếp tiếng Việt đã lưu của Author |
| `set_author_conversation_preference` | Lưu câu trả lời đồng ý/từ chối một lần, hoặc yêu cầu chủ động bật/tắt về sau |
| `list_author_projects` | Chỉ liệt kê project mà Author được truy cập |
| `prepareStoryContext`, `getStoryDocument` | Đọc context hiện hành và tài liệu Cloud |
| `createCanonProposal`, `createRevision` | Ghi proposal/revision chờ tác giả duyệt |
| `grant_review_approval_permission` | Cấp `review.approve` một lần theo author/project/conversation sau khi tác giả yêu cầu; tôn trọng confirmation của host nếu có; không tự duyệt review |
| Focused operation tools | Mỗi operation/action được expose bằng một tool riêng, tên và description mô tả đúng hành vi/side effect; backend vẫn dùng dispatcher nội bộ |

Public MCP không còn generic operation selector. Các nhóm context/knowledge/chapter/idea/motif/skill, proposal/draft/revision, GitHub sync, review actions và soft-delete được expose thành focused tools. Backend vẫn dispatch qua operation service nội bộ; GitHub sync chỉ trao handoff có thời hạn, không trao GitHub token.

Khi `get_profile.vietnameseAuthorConversationEnabled` là `null`, GPT hỏi tác giả một lần có muốn dùng cách trò chuyện tiếng Việt tự nhiên không rồi chỉ gọi `set_author_conversation_preference` sau câu trả lời rõ ràng. `false` nghĩa là đã từ chối: không hỏi lại. Tác giả vẫn có thể chủ động yêu cầu bật hoặc tắt. Skill [`novelos-vietnamese-author-conversation`](../../skills/vietnamese-author-conversation/SKILL.md) chỉ áp dụng khi lựa chọn là `true` và lượt hiện tại dùng tiếng Việt; nó không thay skill sửa prose hoặc quyền duyệt.

`workflowPermission` hỗ trợ `listPendingReviews`, `approveReview`, `getPermissionStatus` và `revokeApproval`. Liệt kê review tài liệu đang chờ không cần quyền duyệt. Tác giả có thể cấp quyền một lần bằng `grant_review_approval_permission` (host confirmation nếu cần) cho đúng author + project + OAuth client + cuộc trò chuyện. Với tác vụ tự duyệt do tác giả đã giao, AI sử dụng lại grant còn hiệu lực cho các review chính xác trong cùng workflow, không hỏi consent lại ở từng level. Focused `approveReview` (`destructiveHint: true`) CHỈ tiêu thụ grant đang có, không tự tạo hoặc gia hạn quyền; nếu grant thiếu/hết hạn/thay scope, server từ chối và yêu cầu cấp lại. Host vẫn có thể hiện xác nhận trên từng thao tác destructive. Grant hết hạn sau 24 giờ và có thể thu hồi. Server lưu mã cuộc trò chuyện dưới dạng SHA-256, không lưu giá trị gốc. Từng lần duyệt vẫn phải là review tài liệu đang `PENDING_REVIEW`, có `expectedBaseVersionId` chính xác, và được kiểm tra đồng bộ trong database. Không có quyền từ chối, phát hành chương hay gọi API admin. OAuth consent thông thường tự nó không cấp quyền duyệt.

Nhóm GitHub sync dùng cùng tool tổng hợp, không tăng số exported tool. Plugin có thể lấy một handoff gắn Author/project/repository và finalize kết quả GitHub sync, nhưng GitHub token không bao giờ đi qua NovelOS MCP. Khi direct commit không khả dụng, ChatGPT App phải dùng GitHub MCP như một kết nối OAuth riêng rồi gửi commit SHA cùng file/manifest về NovelOS để validate. Nếu NovelOS không còn credential đọc private repo, GitHub MCP là trust boundary do Author cấp quyền và NovelOS không tuyên bố đã tự đọc lại commit đó. Chi tiết ở [Ba nguồn Local, Cloud và GitHub](06_LOCAL_CLOUD_STORAGE.md).

## Rào chắn bảo mật

1. Token phải được Supabase xác thực và có `client_id`, issuer đúng, audience đúng, chưa hết hạn/chưa nằm trước `nbf`.
2. User phải là `editor` hoặc `admin`; Admin được dùng MCP như Author, không mang quyền Admin vào tool.
3. Mỗi operation resolve lại project theo user trước khi gọi service và validate DTO hiện hành.
4. OAuth token bị chặn ở REST thông thường; không thể dùng MCP grant để gọi vòng sang admin API.
5. Write idempotent yêu cầu `Idempotency-Key` khi use case tương ứng cần; mọi mutation vẫn được audit.
6. Author xem và thu hồi từng OAuth grant ở `/settings/account`.

## Triển khai và phát hành

Supabase phải bật OAuth Server, Authorization Path `/oauth/consent` và Dynamic OAuth Apps. Cấu hình server cần public web/API base URL, issuer/audience và redirect-host allowlist khớp môi trường. Nếu môi trường production đã đặt `MCP_OAUTH_ALLOWED_REDIRECT_HOSTS`, phải thêm `grok.com,console.x.ai,claude.ai,claude.com` vào giá trị hiện có (đổi mặc định trong mã không ghi đè env). Sau khi deploy, xóa connector NovelOS-MCP cũ ở Grok rồi Connect lại với endpoint `https://example.com/api/v1/mcp`; cần thấy màn hình đăng nhập/consent NovelOS trước khi gọi tool. Checklist khai báo App Store, legal URL và smoke test nằm trong [runbook phát hành ChatGPT App](../operations/NOVELOS_CHATGPT_APP_SUBMISSION.md).

## Source-of-truth

- MCP runtime/tools: [`author-mcp.service.ts`](../../server/src/modules/author-mcp/author-mcp.service.ts), [`author-mcp.controller.ts`](../../server/src/modules/author-mcp/author-mcp.controller.ts)
- Internal operation registry/dispatcher: [`author-mcp-operation.policy.ts`](../../server/src/modules/author-mcp/author-mcp-operation.policy.ts), [`author-mcp-operation.service.ts`](../../server/src/modules/author-mcp/author-mcp-operation.service.ts); public MCP exposes focused wrappers instead of the generic selector.
- Quyền duyệt theo phiên và kiểm tra atomic: migration [`063_author_mcp_session_approval_permission.sql`](../../server/database/migrations/063_author_mcp_session_approval_permission.sql)
- OAuth metadata/claims: [`author-mcp-oauth.ts`](../../server/src/modules/author-mcp/author-mcp-oauth.ts)
- Consent/allowlist/grants: [`oauth-authorization.service.ts`](../../server/src/modules/auth/oauth-authorization.service.ts), [`OAuthConsentPage.tsx`](../../web/src/modules/auth/presentation/pages/OAuthConsentPage.tsx)
