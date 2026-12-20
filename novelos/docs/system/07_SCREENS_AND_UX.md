# 7. Danh sách màn hình và UX flows

```mermaid
flowchart TB
  LAND[Landing / Public stories / Legal] --> LOGIN[Google sign-in]
  LOGIN --> ROLE{Account role}
  ROLE -->|reader| REQUEST[Request Author access]
  ROLE -->|editor/admin| HOME[Dashboard]
  HOME --> PROJECTS[Projects]
  PROJECTS --> MODE{Open data source}
  MODE --> LOCAL[Local project]
  MODE --> CLOUD[Cloud project]
  LOCAL --> STUDIO[Project Studio]
  CLOUD --> STUDIO
  STUDIO --> PLAN[Plan]
  PLAN --> WRITE[Write]
  WRITE --> REVIEW[Review]
  REVIEW --> PUBLISH[Publish]
  STUDIO --> CONTEXT[Story Bible / Knowledge]
  STUDIO --> SYNC[Source & Sync]
  ROLE -->|admin| ADMIN[Admin screens]
  ACCOUNT[Account settings] --> OAUTH[OAuth grants]
  OAUTH -->|revoke| ACCOUNT
  ACCOUNT --> GH[GitHub MCP]
  GH --> REPO[Project → repo / branch / root]
```

## Route cấp ứng dụng

| Nhóm | Route | Người dùng / mục tiêu |
| --- | --- | --- |
| Public | `/`, `/stories`, `/stories/:slug`, chapter route | Khám phá và đọc truyện |
| Legal/help | `/privacy`, `/terms`, `/rules`, `/support` | Điều khoản, hỗ trợ, chuẩn bị public App |
| Auth/OAuth | `/auth/callback`, `/oauth/consent` | Hoàn tất đăng nhập; cấp/khước từ quyền MCP |
| Author home | `/dashboard`, `/projects`, `/ideas`, `/guide` | Tiếp tục công việc, chọn/tạo project, xem hướng dẫn |
| Project | `/projects/:projectId/:destination` | Studio hợp nhất cho Local hoặc Cloud project |
| Storage | `/workspace-sync` | Chọn thư mục, bind Cloud, Preview/Sync/conflict |
| GitHub MCP | `/settings/github-mcp` | Kết nối GitHub cấp Author, bind repo và Preview/Sync GitHub↔Cloud |
| Account | `/settings/account` | Hồ sơ, session và OAuth grants |
| Admin | `/admin/analytics`, `/admin/users`, `/admin/projects`, `/admin/docs` | Vận hành hệ thống |
| Admin skills | `/admin/skills`, `/admin/skills/archived`, `/admin/skills/experiences` | Global skill, archive và correction learning |
| Admin GPT | `/settings/admin-gpts` | Legacy/admin-only credential và cấu hình quản trị; không phải Author MCP |

`/cloud-projects/:projectId` và một số route cũ chỉ là compatibility/redirect, không phải điểm vào UX chuẩn mới.

## Navigation bên trong project

| Nhóm | Destination / view |
| --- | --- |
| Tổng quan | `overview`, `statistics` |
| Soạn thảo | `write`; `review?view=gpt|raw|versions`; `quality?view=audit|health`; `publish` |
| Dàn ý | `plan?view=outline|ideas|chapters` |
| Tài nguyên | `bible?view=canon|world|timeline|foreshadowing`; `knowledge?view=source|style` |
| Cài đặt | `settings`, `skills`, `source-sync`, `ai-config` |

## Hành trình UX chính

### Tạo và mở project

Từ Dashboard/Projects, Author chọn **Cloud** hoặc **Local** ngay khi tạo. Hai đích không tự sync. Khi mở project, shell giữ project context, source mode và trạng thái Cloud; sidebar desktop/mobile dùng cùng destination map.

### Viết và duyệt

`Plan → Write → Review` là đường chính. Review tách GPT proposal, RAW và Versions để tránh nhầm đầu ra AI với bản active. AI lưu RAW trực tiếp, không cần approve. Tác giả tạo và lưu EDIT versions, chọn EDIT để publish thành PUBLIC snapshot và có thể đổi ACTIVE PUBLIC. Approve/reject áp dụng cho proposal cần duyệt; publish là hành động riêng, có loading/error và không được suy ra từ navigation.

### Đồng bộ

`Source & Sync` luôn yêu cầu Preview trước Execute, hiển thị hướng sync và số create/update/delete/conflict. Conflict mở diff và lựa chọn winner/merge; rời màn hình không được biến partial run thành “đã đồng bộ”.

### Kết nối ChatGPT

ChatGPT chuyển Author tới `/oauth/consent`. Trang hiển thị client, email, redirect URI, scopes và nút Allow/Deny; user chưa đăng nhập được đưa qua Google OAuth rồi quay lại consent. Grant đã cấp được xem/thu hồi tại Account settings.

### Kết nối GitHub

Author mở `/settings/github-mcp`, cấp OAuth GitHub một lần cho tài khoản NovelOS, sau đó chọn rõ Cloud project, repository, branch và root path. Mỗi lần GitHub↔Cloud đều Preview trước Execute. Khi direct commit bị chặn, UI trả `PLUGIN_REQUIRED`; NovelOS GPT Plugin dùng handoff không chứa token và GitHub MCP được Author cấp quyền riêng.

## Quy tắc access và UI

- Public route render không cần Studio account context.
- Protected route đợi session; reader thấy luồng xin quyền Author, Author thiếu profile thấy onboarding.
- UI có thể ẩn action Admin, nhưng server `@ApiRoles('admin')` mới là enforcement cuối.
- Admin là Author mở rộng: cùng dùng màn hình/project API Author và có thêm Admin navigation/API.
- Nhãn mới phải có cả `vi`/`en`, giữ loading/empty/error/conflict state và component design system hiện có.

## Source-of-truth

- Route files: [`web/src/routes/`](../../web/src/routes/)
- Route access: [`studio-access-policy.mjs`](../../web/src/modules/auth/domain/studio-access-policy.mjs), [`StudioAccessGate.tsx`](../../web/src/modules/auth/presentation/components/StudioAccessGate.tsx)
- Project navigation: [`StudioNavigation.tsx`](../../web/src/modules/studio/presentation/components/shell/StudioNavigation.tsx), [`studio-navigation-layout.mjs`](../../web/src/modules/studio/domain/studio-navigation-layout.mjs)
- Sync UX: [`WorkspaceSyncPage.tsx`](../../web/src/modules/workspace-sync/presentation/pages/WorkspaceSyncPage.tsx)
- OAuth UX: [`OAuthConsentPage.tsx`](../../web/src/modules/auth/presentation/pages/OAuthConsentPage.tsx), [`AuthorChatGptAppPanel.tsx`](../../web/src/modules/auth/presentation/components/AuthorChatGptAppPanel.tsx)
- GitHub UX: [`GithubMcpSettingsPage.tsx`](../../web/src/modules/github-sync/presentation/pages/GithubMcpSettingsPage.tsx)
