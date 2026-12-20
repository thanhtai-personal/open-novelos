# 2. Xác thực, session và Author role

**Phạm vi được chốt (AUTH reviewer-only):** Người dùng NovelOS chỉ đăng nhập Google. Username/password chỉ dành cho tài khoản kiểm thử do admin cấp, có toàn bộ quyền role `editor` (Author). Tài khoản có thể làm việc trong Studio sau khi đăng nhập; không bị giới hạn chỉ gọi MCP. Trang đăng nhập công khai vẫn Google-only, còn form reviewer được đặt trong OAuth consent để phục vụ quá trình xét duyệt plugin. Không đăng ký, quên mật khẩu hoặc thay username qua giao diện công khai. Không tự động duyệt OAuth consent.

```mermaid
sequenceDiagram
  actor U as Người dùng / Reviewer
  participant W as NovelOS Web/BFF
  participant S as Supabase Auth
  participant A as Nest API
  alt Người dùng thật
    U->>W: Sign in with Google
    W->>S: Authorization code + PKCE
  else Reviewer trong OAuth consent
    U->>W: Username + password cho test account
    W->>A: POST /auth/login (rate limited)
    A->>A: Kiểm tra app_users.is_test_account=true
    A->>S: Xác thực password theo reviewer UID
  end
  W->>W: HttpOnly session cookie + CSRF
  U->>W: Tiếp tục OAuth consent bằng authorization_id
  W-->>U: Hiển thị quyền yêu cầu; người dùng tự approve/deny
```

## Luồng xác thực request trong API (đang chạy)

Supabase giữ danh tính; SelfHosted giữ hồ sơ, phiên bị thu hồi, giới hạn đăng nhập và lịch sử đăng nhập.

```mermaid
sequenceDiagram
  participant B as BFF / Client
  participant G as ApiRoleGuard
  participant A as AuthService
  participant S as Supabase Auth
  participant D as SelfHosted PostgreSQL
  B->>G: Bearer access token
  G->>G: Token có client_id OAuth? -> 403 (chỉ dùng cho /mcp)
  G->>A: requireUser(request) (cache theo request)
  A->>S: auth.getUser(token)
  A->>D: revoked_auth_sessions có fingerprint token?
  A->>D: SELECT app_users (chưa có thì bootstrap idempotent)
  A->>A: status locked/disabled -> 401
  A-->>G: AuthUser(role, status)
  G->>G: @ApiRoles(...) kiểm role -> 403 ROLE_REQUIRED
```

- **Đăng nhập người dùng thật:** Google OAuth + PKCE qua BFF; API chỉ xác minh token.
- **Đăng nhập reviewer/test:** `POST /auth/login` → `consumeLoginAttempt` (hash IP + tài khoản, 8 lần/15 phút/tài khoản, 30 lần/IP) trên SelfHosted → `findTestAccount` (`is_test_account=true`) → Supabase `signInWithPassword` → so khớp user ID → ghi `app_user_login_events`.
- **`POST /auth/studio/login`** thêm bước `assertStudioAccess` (chỉ `editor`/`admin`).
- **Đăng xuất:** ghi fingerprint token vào `revoked_auth_sessions` trước, rồi `auth.admin.signOut`. Nếu Supabase tạm lỗi thì phiên vẫn bị API từ chối.
- **Đăng ký / quên mật khẩu công khai:** trả `403 GOOGLE_SIGN_IN_ONLY`.

## Author workflow (cấp quyền và phạm vi)

```mermaid
flowchart TD
  R[reader] -->|POST /auth/me/author-access-request| P[author_access_requests: PENDING]
  P -->|admin duyệt - transaction, khóa dòng| E[role = editor]
  P -->|admin từ chối| R
  E --> ST[Studio + API Author]
  AD[admin - đổi role trực tiếp] --> E
  AD -->|hạ về reader| REV[thu hồi Publisher credentials + audit]
  E --> PRJ[Project: owner_user_id]
  PRJ -->|workspace idea của chính mình| NEW[Thăng cấp: project + story_idea nguồn gốc + liên kết trong 1 transaction]
  PRJ -->|yêu cầu chuyển chủ| TR[owner transfer: chủ hiện tại duyệt, transaction]
  E --> MCP[ChatGPT MCP: OAuth token, project-scoped, không approve hộ]
  E --> PUB[Publisher Open ID: credential hash, theo project, hết hạn, thu hồi]
```

- `reader` xin quyền → admin duyệt: `reviewAuthorAccessRequest` kiểm admin active, khóa dòng yêu cầu `PENDING`, nâng `role` lên `editor` (giữ `admin`), ghi audit trong cùng transaction.
- Admin không đổi được role của chính mình; hạ về `reader` thu hồi mọi Publisher credential của người đó.
- Quyền project dựa trên `projects.owner_user_id`; admin xem registry nhưng nội dung project vẫn thuộc tác giả (`canAccessAllProjects()` luôn `false`).
- Thăng cấp ý tưởng: chỉ ý tưởng **do chính tác giả tạo**, chưa lưu trữ, chưa gắn project; lỗi bất kỳ thì rollback toàn bộ.
- Chuyển chủ project: yêu cầu → chủ hiện tại duyệt; hệ thống khóa yêu cầu và project, kiểm người nhận còn là `editor`/`admin` active, rồi đổi chủ và ghi audit.

## Mô hình quyền

Username chỉ là alias đăng nhập của tài khoản **test** trong `app_users`, gắn với email kỹ thuật `@novelos.invalid` của Supabase Auth. Không sử dụng username để đăng nhập tài khoản Google thường; không lưu password trong NovelOS. Admin tạo reviewer ở quyền `editor`, rồi cấp quyền tác giả và sandbox cần thiết một cách tường minh khi kiểm thử. Không cấp quyền mặc định vào bất kỳ project thực nào.

Trong UI, **Author tương ứng role `editor`**. `admin` là một Author đặc biệt: dùng được toàn bộ API Author và có thêm API Admin. `reader` chỉ dùng nội dung public và luồng xin quyền; không vào Studio.

| Principal | Public | Author API/project | Admin API | Approve trong UI |
| --- | ---: | ---: | ---: | ---: |
| Khách | Có | Không | Không | Không |
| `reader` | Có | Không | Không | Không |
| `editor` (Author) | Có | Có, sau kiểm tra project | Không | Có |
| `admin` | Có | Có | Có | Có |
| OAuth MCP token | Discovery MCP; tool sau auth | Chỉ qua `/mcp`, project-scoped | Không | **Không** |

API role chỉ là lớp đầu. Mỗi use case project phải tiếp tục resolve project theo user; không dùng `projectId` từ request như bằng chứng quyền sở hữu. Token OAuth có `client_id` bị chặn khỏi REST thông thường và chỉ hợp lệ ở MCP.

## Quarter Full Publisher và GPT Open ID

NovelOS Web chỉ hỗ trợ **Google OAuth** cho người dùng thường. Password qua BFF chỉ phục vụ reviewer đã được admin tạo khi đang thực hiện OAuth consent.
Chrome extension Quarter Full Publisher không có luồng đăng nhập email/mật khẩu riêng.

Publisher extension nhận một **GPT Open ID access token** dạng `novelos_gpt_...` do NovelOS cấp trước cho đúng project. Token này chỉ được dùng ở bridge đọc dành cho publisher:

- `GET /api/v1/gpt/publisher/session`: xác thực token và trả project scope đã gắn trong `gpt_access_credentials`.
- `GET /api/v1/gpt/publisher/chapter`: đọc chapter thuộc CURRENT chapter map của chính project đó.
- Project scope được lấy từ credential phía server; extension không gửi Project ID để tự chọn scope.
- Token hết hạn, bị revoke, không còn project scope hoặc user không còn quyền Author đều bị từ chối.
- Bridge này không phải MCP OAuth token và không mở lại general GPT REST API đã loại bỏ.

## Session và lỗi an toàn

- Browser không nhận access/refresh token; chúng nằm trong cookie HttpOnly do BFF quản lý.
- Cookie phiên dùng `HttpOnly`, `Secure` trên HTTPS và `SameSite=Lax`; reviewer BFF và Google dùng chung cơ chế refresh/revoke/logout.
- `returnTo` chỉ nhận đường dẫn nội bộ để tránh open redirect.
- Mutation cùng origin cần CSRF; proxy giới hạn body và loại header nhạy cảm.
- Reviewer login phải giới hạn tần suất, tránh dò tài khoản và không ghi mật khẩu/token vào URL, log hoặc analytics. Không có public password registration/recovery.
- Refresh chạy sớm và single-flight theo refresh token fingerprint để tránh nhiều request cùng đổi token.
- Callback sai/mất state, code exchange lỗi hoặc role không đủ đều dừng trước Studio.
- Từ `/oauth/consent?authorization_id=...`, đăng nhập bằng cách nào cũng quay lại đúng consent session; login không tự approve hoặc cấp MCP scope.
- Logout xóa session phía BFF; OAuth grant cho ChatGPT được thu hồi riêng tại Account settings.

## Ranh giới password reviewer

- `POST /api/v1/auth/login` kiểm tra `is_test_account=true` và đối chiếu Supabase user ID. API không được xác thực tài khoản người dùng thật bằng password.
- BFF chỉ dùng `/api/auth/password/login` để tạo cookie session cho reviewer. Không expose signup/forgot/reset qua BFF.
- Trên `/oauth/consent?authorization_id=...`, người dùng thường tiếp tục qua Google; reviewer có form riêng. Đăng nhập xong quay về đúng authorization_id; approve/deny vẫn do người dùng quyết định.
- Username chỉ admin quản lý. Không cho người dùng thường tự tạo hoặc sửa username.
- Mật khẩu reviewer phải truyền qua kênh bảo mật do OpenAI Platform cung cấp; không commit và không hiển thị trong log.

## Checklist môi trường trước AUTH-01/02

- Đối chiếu `NOVELOS_DATABASE_TARGET` của API với `VITE_NOVELOS_DATABASE_TARGET` lúc build Web, URL Supabase được chọn và publishable/anon key của **cùng project**. Web build phải được tạo lại khi đổi target; không lấy `.env` cũ làm bằng chứng production.
- Trên đúng Supabase project, kiểm tra Google provider và Supabase OAuth Server. Email/password provider phải giới hạn đăng ký công khai và dùng riêng cho test account do admin provision; nên tắt public email signup trong Supabase Auth. Kiểm tra rate limits bằng QA account.
- Kiểm tra OAuth Server, Authorization Path `/oauth/consent`, Dynamic OAuth Apps, issuer/audience và redirect-host allowlist cho MCP. Consent vẫn phải yêu cầu quyết định của Author.
- Xác nhận API và Web deployment thực tế dùng cùng project trước khi thử reviewer login trong OAuth consent. Không đưa service-role key, mật khẩu hoặc token vào `VITE_*`, source, log hay báo cáo.

Local config được đối chiếu ngày 19/10/2026: `server/.env.local`, `server/.env.production`, `web/.env` và `web/.env.production` đều chọn `secondary`; URL được chọn khớp theo cặp dev/production và key cần thiết có mặt. Đây là kiểm tra file local, **chưa xác minh** cài đặt Auth trên dashboard hoặc env của deployment. `server/.env` còn fallback `primary` cũ nên không được dùng để suy đoán target đang deploy.

## Route theo quyền

- Public: `/`, `/stories/**`, `/auth/callback`, `/oauth/consent`, `/privacy`, `/rules`, `/support`, `/terms`.
- Author/Admin: dashboard, projects, project Studio, ideas, guide, account và workspace sync.
- Admin-only: màn hình/API quản trị; server decorator `@ApiRoles('admin')` vẫn là rào chắn cuối.

## Source-of-truth

- BFF callback/session: [`auth-bff.server.ts`](../../web/src/modules/auth/server/auth-bff.server.ts), [`auth-session.server.ts`](../../web/src/modules/auth/server/auth-session.server.ts)
- Client callback: [`useOAuthCallback.ts`](../../web/src/modules/auth/presentation/hooks/useOAuthCallback.ts)
- Gate/route policy: [`StudioAccessGate.tsx`](../../web/src/modules/auth/presentation/components/StudioAccessGate.tsx), [`studio-access-policy.mjs`](../../web/src/modules/auth/domain/studio-access-policy.mjs)
- Server auth/role: [`auth.service.ts`](../../server/src/modules/auth/auth.service.ts), [`api-role.guard.ts`](../../server/src/common/guards/api-role.guard.ts)
- MCP OAuth boundary: [ChatGPT App / MCP OAuth](03_CHATGPT_MCP_OAUTH.md)
