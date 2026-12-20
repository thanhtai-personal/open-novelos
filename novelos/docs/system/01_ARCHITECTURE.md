# 1. Kiến trúc tổng thể -- update

## Kiến trúc đích: Supabase Auth + SelfHosted PostgreSQL

```mermaid
flowchart TB
  U[Browser / Author] --> R[TanStack Start routes + React UI]
  R --> S[Hooks / Query / Service]
  S -->|Cloud REST qua /api/novelos/*| BFF[Web BFF]
  BFF -->|Bearer Supabase access token| API[NestJS API on SelfHosted]
  API -->|Verify JWT / Auth operations| AUTH[Supabase Auth Cloud - one project]
  API -->|Business queries / transactions| DB[(SelfHosted PostgreSQL 16)]
  API -->|Profile image and existing files, temporary| STORAGE[Supabase Storage - temporary]
  S -->|File System Access API| L[(Local Workspace)]
  API -->|OAuth token server-side / guarded Git commit| G[(GitHub repository)]
  R -->|Public story| P[Story projections]
  API -->|POST /mcp| MCP[Stateless MCP runtime]
  C[ChatGPT App] -->|OAuth Bearer| MCP
  MCP --> API
  C -->|GitHub OAuth riêng| GMCP[GitHub MCP]
  GMCP --> G
```

### Ranh giới dịch vụ

| Thành phần | Trách nhiệm | Ranh giới |
|---|---|---|
| Vercel Studio / BFF | UI, HttpOnly cookie session, CSRF, refresh/proxy | Không kết nối trực tiếp PostgreSQL; không đưa token nhạy cảm cho JavaScript |
| Supabase Auth Cloud | Danh tính, Google OAuth, password flows được bật, access/refresh token, quản trị Auth user | Một project duy nhất; không dùng làm database nghiệp vụ đích |
| NestJS API trên SelfHosted | Xác minh JWT, authorization, validation, nghiệp vụ và transaction | Không tin userId/role từ client; không bỏ kiểm tra quyền khi chuyển DB |
| SelfHosted PostgreSQL | Hồ sơ ứng dụng và toàn bộ dữ liệu nghiệp vụ NovelOS | Chỉ truy cập qua network nội bộ; runtime role least-privilege |
| Supabase Storage | Lưu file đang được source sử dụng trong giai đoạn chuyển tiếp | Chưa chuyển ở đợt đầu; phải kiểm kê bucket/object và quyền trước quyết định tiếp |
| Local Workspace | Source Markdown/JSON do tác giả cấp quyền thư mục | Không phải bản sao tự động hoặc backup đầy đủ của Cloud |
| GitHub Sync | Bind repo/branch/path, preview và commit | Không force push, không đưa token cho browser/MCP |
| MCP | Adapter công khai cho ChatGPT, tool surface tối thiểu | API vẫn thực hiện authorization; MCP không tự cấp quyền duyệt/từ chối/phát hành |

## Luồng request và xác thực

1. Browser gọi BFF cùng origin; BFF kiểm tra CSRF với mutation và quản lý session bằng HttpOnly cookies.
2. BFF chuyển access token Supabase tới NestJS API qua Bearer token.
3. NestJS xác minh chữ ký JWT, issuer, audience, expiry và các claim cần thiết. Giai đoạn đầu giữ phương thức xác minh tương thích hiện tại; đánh giá JWKS local verification riêng sau khi làm rõ key rotation và chính sách revocation.
4. API lấy UUID từ claim `sub`; không nhận danh tính từ request body/query để quyết định quyền.
5. API truy vấn SelfHosted PostgreSQL qua repository/service và parameterized SQL; mọi authorization/ownership checks nằm ở backend và/hoặc database constraints thích hợp.
6. Supabase Auth vẫn xử lý sign-in, OAuth, refresh, password/admin Auth operations. Mọi truy vấn hồ sơ/nghiệp vụ đi vào SelfHosted; không còn PostgREST của Supabase.
7. Supabase Storage tạm thời tiếp tục phục vụ upload/download đã tồn tại; không coi việc giữ Auth đồng nghĩa bắt buộc giữ database Supabase.

## Định danh người dùng

- `auth.users.id` trong Supabase Auth là identity UUID chuẩn.
- SelfHosted lưu UUID đó trong `app_users.id` và các cột tham chiếu người dùng.
- Không có foreign key xuyên database tới `auth.users`; API chịu trách nhiệm bảo đảm hồ sơ ứng dụng gắn với Auth identity hợp lệ.
- Luồng tạo/đồng bộ hồ sơ phải idempotent, xử lý user chưa có app profile và trường hợp Auth user bị khóa/xóa.
- Không sao chép bảng nội bộ `auth.users` sang SelfHosted; chỉ chuyển dữ liệu nghiệp vụ được duyệt.

## Database và môi trường

- SelfHosted PostgreSQL 16 là database nghiệp vụ đích của NovelOS.
- Chỉ một Supabase project giữ Auth; không duy trì lựa chọn database secondary.
- API và PostgreSQL giao tiếp qua Docker network nội bộ; không dùng loopback container để gọi container khác.
- PostgreSQL không publish ra Internet. Runtime role không phải superuser; connection pool có giới hạn theo tài nguyên VPS.
- Secrets chỉ nằm trong secret file/secret manager trên server; không commit vào Git hoặc đưa vào frontend.

## Kiến trúc source (nhánh `feature/selfhosted-postgres-cutover`)

Topology cố định, không còn cờ bật/tắt: Supabase giữ **Auth và Storage**; **mọi dữ liệu ứng dụng** nằm trong SelfHosted PostgreSQL. `SELFHOSTED_DATABASE_URL` là bắt buộc, thiếu hoặc trỏ vào Supabase thì API không khởi động.

```mermaid
flowchart LR
  subgraph API[NestJS API - server/src]
    GUARD[ApiRoleGuard + AuthService]
    MOD[modules/*: admin, auth, stories, story-workflow, workspace-sync, wallet...]
    SUP[SupabaseService.createServiceRoleClient]
    COMPAT[PostgrestCompatClient]
    REPO[AuthRepository - SQL tường minh]
    PG[PostgresService - pg Pool]
  end
  GUARD --> MOD
  MOD --> SUP
  MOD --> REPO
  SUP -->|from / rpc| COMPAT
  SUP -->|auth / storage, tạo lười| SBREAL[Client Supabase thật]
  COMPAT --> PG
  REPO --> PG
  PG --> DB[(SelfHosted PostgreSQL - role novelos_app)]
  GUARD -->|getUser JWT| SBAUTH[Supabase Auth]
```

| Lớp | File | Vai trò |
|---|---|---|
| Guard & auth | `common/guards/api-role.guard.ts`, `modules/auth/auth.service.ts` | Xác thực JWT, nạp `app_users`, kiểm role, chặn token OAuth của bên thứ ba khỏi REST |
| Truy cập dữ liệu kiểu Supabase | `common/postgres/postgrest-compat.client.ts` | `from()`/`rpc()` chạy trên `pg`; ~400 call site `.from()` và 66 `.rpc()` không phải viết lại |
| Truy cập dữ liệu tường minh | `modules/auth/auth.repository.ts` | SQL tham số hóa, transaction, `FOR UPDATE` cho users, audit, projects, owner-transfer, credentials, ý tưởng, thăng cấp ý tưởng thành project |
| Kết nối | `common/postgres/postgres.service.ts` | Pool giới hạn, `statement_timeout`, readiness |
| Cấu hình | `common/config/app-config.service.ts` | Hằng topology, kiểm tra `SELFHOSTED_DATABASE_URL` khi khởi động |

Hai đường vào SelfHosted cùng dùng một pool và một runtime role. Client tương thích trả lỗi dạng `{message, code, details, hint}` giống PostgREST; phần không hỗ trợ (`textSearch`, `csv`, ép kiểu trong `select`, lọc theo cột bảng embed) trả về object lỗi thay vì làm sập tiến trình.

### Dựng schema

1. `scripts/database/selfhosted-legacy.mjs`: áp baseline và `database/migrations` của Supabase sau bộ chuyển đổi (bỏ `auth.users`, policy/RLS, `storage.*`; tạo ba role rỗng `anon`/`authenticated`/`service_role`).
2. `database/selfhosted/migrations` (001–011): bảng native, thay trigger/hàm trùng tên, giữ quyền tối thiểu.
3. Bước `--grants`: DML cho các bảng chỉ có ở legacy.

Lệnh: `db:selfhosted:legacy:plan` → `db:selfhosted:legacy:migrate` → `db:selfhosted:migrate` → `db:selfhosted:legacy:grants`.

## Trạng thái và giới hạn

- Mã đã xây xong nhưng **chưa chạy trên database thật**; chưa có công cụ import dữ liệu Supabase → SelfHosted.
- RPC chạy dưới `novelos_app` (security invoker) nên có thể cần nới quyền theo từng RPC lỗi, không nới đại trà.
- Supabase Storage (ảnh đại diện, snapshot công khai) và Auth vẫn phụ thuộc Supabase.
- Chỉ merge vào `main` sau khi test xong trên server release. Chi tiết: [supabase-auth-selfhosted-data-architecture.md](../architecture/supabase-auth-selfhosted-data-architecture.md).

## Source-of-truth

- Web/BFF: [novelos-api-proxy.server.ts](../../web/src/modules/auth/server/novelos-api-proxy.server.ts), [auth-bff.server.ts](../../web/src/modules/auth/server/auth-bff.server.ts)
- Auth client: [auth.gateway.ts](../../web/src/modules/auth/infrastructure/auth.gateway.ts)
- Server modules: [server/src/modules](../../server/src/modules/)
- Supabase integration: [server/src/common/supabase](../../server/src/common/supabase/)
- Database migrations: [server/database/migrations](../../server/database/migrations/)
- SelfHosted deployment: [infra/selfhosted](../../infra/selfhosted/)
- Migration plan: [task.md](../../../task.md), [SUPABASE-EXIT-PLAN.md](../operations/SUPABASE-EXIT-PLAN.md)
- Local/Cloud/GitHub boundary: [Ba nguồn Local, Cloud và GitHub](06_LOCAL_CLOUD_STORAGE.md)

## Nguyên tắc thay đổi

- Mỗi phase có commit riêng, test và bằng chứng trước khi chuyển phase.
- Không đổi production database target trước khi schema, repository, migration và rollback được kiểm chứng.
- Không xóa Supabase project/Auth users hoặc database nguồn trong giai đoạn chuyển đổi.

## Công cụ kiểm kê phụ thuộc Supabase

Backend có lệnh `npm run db:audit:supabase` trong `novelos/server` để quét tham chiếu Supabase ở server, web, infrastructure, packages và shared code. Báo cáo phân loại Auth, Storage, client creation, cấu hình, cùng các lời gọi `.from()`/`.rpc()` cần người rà soát thủ công. Đây là công cụ inventory heuristic, không phải bộ phân tích AST và không chứng minh mọi call site động đã được phát hiện. Không dùng kết quả scan đơn lẻ làm điều kiện xóa Supabase secondary hoặc cutover.
