# Mục lục tài liệu NovelOS

Mọi hành vi **đang chạy** của NovelOS được mô tả trong một bộ chuẩn duy nhất: [tài liệu hệ thống hiện hành](system/README.md). Các thư mục còn lại là yêu cầu, quyết định, runbook hoặc bằng chứng lịch sử; không phải contract chức năng song song.

| Cần tìm | Vào đâu |
| --- | --- |
| Kiến trúc, auth, MCP, writing, version, storage và UX hiện hành | [Tài liệu hệ thống](system/README.md) |
| Yêu cầu sản phẩm hiện hành | [Yêu cầu](requirements/00_REQUIREMENTS_INDEX.md), đặc biệt [bản tổng hợp tiếng Việt](requirements/CURRENT_PROJECT_REQUIREMENTS_VI.md) |
| Lý do chọn giải pháp kỹ thuật | [`decisions/`](decisions/) — các ADR |
| Vận hành/phát hành | [`operations/`](operations/), gồm [Hướng dẫn triển khai VPS SelfHosted](operations/SELFHOSTED-VPS-SETUP.md), [Kiến trúc PostgreSQL dùng chung trên SelfHosted](operations/SELFHOSTED-POSTGRES-ARCHITECTURE.md) và [Kế hoạch tách Supabase](operations/SUPABASE-EXIT-PLAN.md), [Backup và restore PostgreSQL](operations/SELFHOSTED-POSTGRES-BACKUP-RESTORE.md) |
| Mẫu và bản xuất Custom GPT | [Custom GPT](GPTs/README.md) |
| Đánh giá, định vị, upgrade và tư liệu cũ | [`reports/`](reports/), [`marketing/`](marketing/), [`upgrade-document/`](upgrade-document/), [tư liệu cũ](legacy/README.md) |

## Ranh giới cần nhớ

- [`novelos/skills/`](../skills/) là nơi lưu kỹ năng sáng tác dùng chung. [Tài liệu workflow](system/04_WRITING_WORKFLOW_AND_SKILLS.md) giải thích cách dùng, không thay thế skill owner.
- [`novelos/projects/<project-id>/`](../projects/) là source-of-truth của từng truyện. `docs/GPTs/` chứa mẫu/bản xuất tham khảo; không dùng các bản xuất đó để ghi đè canon của project.
- `requirements/` trả lời **cần gì**; `system/` trả lời **đang chạy thế nào**; `decisions/` trả lời **vì sao chọn cách đó**; `operations/` trả lời **vận hành ra sao**.
- Tài liệu có ngày trong `reports/`, `marketing/`, `analytics/`, `upgrade-document/` là snapshot/bằng chứng tại thời điểm ghi, không ghi đè bộ `system/`.
