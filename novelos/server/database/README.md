# NovelOS Database

## Kiến trúc đích

- **SelfHosted PostgreSQL 16** là database nghiệp vụ duy nhất của NovelOS.
- **Supabase Auth Cloud** tiếp tục là Identity Provider; chỉ dùng một Supabase project.
- Không dùng Supabase PostgreSQL làm database nghiệp vụ sau khi cutover.
- Không còn database target `secondary` trong kiến trúc đích.
- Supabase Storage hiện được giữ tạm thời; xử lý riêng sau inventory.

> Trạng thái hiện tại: API SelfHosted đã chạy healthy nhưng vẫn đang sử dụng Supabase primary cho các truy vấn hiện hữu. SelfHosted database chưa được bootstrap schema nghiệp vụ. Không đổi production target hoặc chạy migration production chỉ dựa vào tài liệu này.

## Phân tách cấu hình

Cần tách rõ các nhóm biến:

- Supabase Auth: project URL và public/service credentials cần thiết cho Auth API. Service-role key chỉ ở server.
- SelfHosted PostgreSQL: một connection string server-side duy nhất cho database nghiệp vụ.
- Supabase Storage: chỉ giữ credentials/client nếu call sites Storage còn sử dụng.

Không tái sử dụng `NOVELOS_DATABASE_TARGET=primary|secondary` để biểu diễn database SelfHosted. Target resolver hiện tại chỉ hiểu hai giá trị Supabase; phải refactor code và scripts trước khi thay env. Không xóa biến secondary trước khi audit mọi consumer ở web, server, scripts và deployment.

## Migration policy

- Giữ SQL migrations append-only; không sửa/squash migration đã phát hành theo cách làm sai checksum/history.
- Trước khi bootstrap PostgreSQL thuần, inventory tất cả extensions, schemas, roles, RLS, policies, triggers, functions, views và Supabase-specific dependencies.
- Các tham chiếu `auth.users`/`auth.uid()`, PostgREST roles và Supabase-managed schemas phải được thay thế có chủ đích.
- `auth.users.id` vẫn là identity UUID ở Supabase Auth; SelfHosted lưu UUID đó trong `app_users.id` và các cột nghiệp vụ. Không có cross-database foreign key.
- Port RPC sang SQL function hoặc service logic có transaction/atomicity tương đương.
- Không chạy `db:fresh:apply`, `db:migrate` hoặc import dữ liệu lên production cho tới khi migration runner hỗ trợ SelfHosted PostgreSQL và target đã được xác nhận rõ.

## Quy trình migration đích

1. Tạo baseline schema cho PostgreSQL 16 thuần trên database thử nghiệm riêng.
2. Chạy migration plan và verify; kiểm tra permissions và query behavior.
3. Refactor backend sang PostgreSQL repository/pool, tách Auth API calls khỏi business data.
4. Chuyển business data, không chuyển Supabase Auth internal tables.
5. Đối soát PK/FK, user UUID, counts, soft-delete, JSON/timestamps và quyền truy cập.
6. Chạy test Auth, CRUD, authorization, rate limit, revocation, backup/restore và performance.
7. Cutover trong maintenance window, có backup cuối và rollback đã diễn tập.

## PostgreSQL runtime

- API truy cập PostgreSQL qua Docker network nội bộ; không dùng `127.0.0.1` từ trong API container.
- PostgreSQL không public; không mở port 5432 ra Internet.
- Runtime role riêng, least privilege; không dùng cluster superuser.
- Pool giới hạn theo tài nguyên VPS và có timeout/graceful shutdown.
- Secrets lưu ngoài Git, permission hạn chế.

## Lệnh hiện hữu

Các scripts `db:fresh:*` và `db:migrate:*` hiện được viết quanh target resolver và giả định schema cũ. Phải kiểm tra/chỉnh sửa chúng trước khi dùng cho SelfHosted PostgreSQL. `db:fresh:plan` có thể dùng để đọc kế hoạch SQL hiện có; kết quả plan không chứng minh SQL tương thích PostgreSQL thuần.

## SelfHosted business database connection

- Runtime configuration is read from `SELFHOSTED_DATABASE_URL`; it is independent of `NOVELOS_DATABASE_TARGET`, which still selects the Supabase project used by existing Supabase-backed flows.
- Database scripts expose `resolveSelfHostedDatabaseUrl()` for explicit future SelfHosted operations. It validates the PostgreSQL URL scheme, host, and database path.
- Existing `db:fresh:*` and `db:migrate:*` commands intentionally remain bound to the legacy selected database resolver. Do not point them at SelfHosted until the migration SQL has been audited for Supabase-specific roles, `auth` schema, RLS, triggers, and Storage dependencies.
- The SelfHosted URL must remain server-side and must never be exposed to browser builds or committed in a real `.env` file.

## Source dependency audit

Run `npm run db:audit:supabase` from `novelos/server` to generate a repository-wide heuristic inventory of Supabase-related source references across server, web, infrastructure, packages, and shared code. Use `npm run db:audit:supabase -- --json` for machine-readable output. The `.from()` and `.rpc()` categories are intentionally marked for manual review because those method names can also occur on non-Supabase clients. SQL findings separately flag `auth.uid()`, `auth.users`, `storage.buckets`/`storage.objects`, RLS policies, PostgREST roles, `SECURITY DEFINER`, and extension declarations. The JSON report also includes `clientDependencies.tables`, `clientDependencies.rpcs`, and `clientDependencies.storageBuckets`. It deduplicates static string-literal arguments passed to `.from('...')` and `.rpc('...')`, and separates `supabase.storage.from('bucket')` from database table names. These lists exclude dynamic expressions and remain heuristic: manually classify every call site by provider, read/write operation, and replacement before declaring a table or RPC migrated. The report is an inventory aid, not proof that every match is a Supabase call or that no dynamic call site exists. Storage bucket names are reported separately so they are not mistaken for database tables.

The audit excludes generated output, dependency directories, and package lockfiles. SQL migrations and deployment/configuration files are included where they use supported text extensions.
