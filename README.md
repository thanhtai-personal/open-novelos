# NovelOS Workspace - UI update

Repository này là workspace của **NovelOS**. Source application nằm trong `novelos/`; các truyện được NovelOS quản lý nằm thật trong `novelos/projects/`.

## Triển khai

- Beta: https://example.com — deploy từ nhánh `release`.
- Vercel deploy từ mirror `example-owner/NovelOS`, đồng bộ từ repo này.

## Tài liệu hệ thống

Bắt đầu tại [mục lục tài liệu NovelOS](novelos/docs/README.md) hoặc mở trực tiếp tài liệu theo chủ đề:

| Chủ đề | Tài liệu |
| --- | --- |
| Tổng quan và mục lục | [Bộ tài liệu hệ thống NovelOS](novelos/docs/system/README.md) |
| Kiến trúc Web/Server | [Kiến trúc tổng thể](novelos/docs/system/01_ARCHITECTURE.md) |
| Authentication và Author/Admin | [Authentication và Author role](novelos/docs/system/02_AUTH_AND_AUTHOR.md) |
| ChatGPT App / MCP OAuth | [ChatGPT MCP OAuth](novelos/docs/system/03_CHATGPT_MCP_OAUTH.md) |
| Quy trình và skill sáng tác | [Writing workflow và skills](novelos/docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md) |
| Quy trình sáng tác chuẩn (Author/AI, Outline, Raw–Approved–Public) | [Quy trình sáng tác chuẩn của NovelOS](novelos/docs/system/10_CREATIVE_WORKFLOW.md) |
| Phiên bản tài liệu | [Document versioning](novelos/docs/system/05_DOCUMENT_VERSIONING.md) |
| Storage và đồng bộ Local/Cloud/GitHub/Notion | [Local, Cloud, GitHub và Notion](novelos/docs/system/06_LOCAL_CLOUD_STORAGE.md) |
| Tự học hệ thống và AI supporter | [Self-learning, consent và các phần chưa triển khai](novelos/docs/system/08_SELF_LEARNING_AND_AI_SUPPORTER.md) |
| Quyết định GitHub sync | [ADR-013: GitHub source + MCP fallback](novelos/docs/decisions/ADR-013-github-as-third-author-storage.md) |
| Màn hình và UX | [Screens và UX flows](novelos/docs/system/07_SCREENS_AND_UX.md) |

## Quy ước khi làm việc với AI agent

Mặc định **bỏ qua unit test** khi làm việc với dự án này để tránh tốn token không cần thiết: agent không viết mới, không cập nhật và không chạy unit test, trừ khi người dùng yêu cầu rõ. Khi cần kiểm tra, ưu tiên typecheck, lint hoặc build có phạm vi hẹp. CI vẫn chạy bộ test hiện có như bình thường.
