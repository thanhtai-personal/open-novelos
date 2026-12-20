# NovelOS — tài liệu hệ thống hiện hành

Đây là **bộ tài liệu chức năng chuẩn duy nhất** của NovelOS. Mỗi tài liệu bắt đầu từ một sơ đồ luồng và trỏ về source-of-truth trong code. Khi tài liệu và code khác nhau, code cùng migration đã triển khai là chuẩn; cập nhật lại bộ này trong cùng thay đổi.

```mermaid
flowchart LR
  A[Kiến trúc] --> B[Auth & Author]
  B --> C[ChatGPT MCP OAuth]
  A --> D[Writing workflow & skills]
  D --> E[Document versioning]
  E --> F[Local / Cloud / GitHub / Notion storage]
  D --> H[Self-learning & AI supporter]
  D --> I[Quy trình sáng tác chuẩn]
  A --> G[Screens & UX]
  B --> G
  D --> G
```

| # | Tài liệu | Câu hỏi được trả lời |
| --- | --- | --- |
| 1 | [Kiến trúc tổng thể](01_ARCHITECTURE.md) | Web, BFF, API, database và local workspace nối với nhau thế nào? |
| 2 | [Authentication và Author role](02_AUTH_AND_AUTHOR.md) | Callback, session, role Author/Admin và ranh giới API hoạt động ra sao? |
| 3 | [ChatGPT App / MCP OAuth](03_CHATGPT_MCP_OAUTH.md) | ChatGPT đăng nhập NovelOS, nhận token và gọi các MCP tool thế nào? |
| 4 | [Writing workflow và skills](04_WRITING_WORKFLOW_AND_SKILLS.md) | AI tạo đề xuất, tác giả duyệt và skill được chọn/phiên bản hóa thế nào? |
| 5 | [Quản lý phiên bản tài liệu](05_DOCUMENT_VERSIONING.md) | RAW/EDIT/PUBLIC của chương và cloud version/knowledgeVersion thay đổi thế nào? |
| 6 | [Local, Cloud, GitHub và Notion](06_LOCAL_CLOUD_STORAGE.md) | Các storage provider và luồng sync có preview, conflict giữa Local/Cloud/GitHub/Notion vận hành thế nào? |
| 7 | [Danh sách màn hình và UX](07_SCREENS_AND_UX.md) | Route nào dành cho public, Author, Admin và hành trình chính là gì? |
| 8 | [Tự học hệ thống và AI supporter](08_SELF_LEARNING_AND_AI_SUPPORTER.md) | Correction experience đi vào skill dùng chung thế nào và tác giả kiểm soát consent ra sao? |
| 9 | [Ràng buộc dữ liệu và bảo mật phản hồi AI](09_AI_DATA_BINDING_AND_CONFIDENTIALITY.md) | Story Graph bắt buộc đọc gì và AI được phép nói gì với tác giả? |
| 10 | [Quy trình sáng tác chuẩn](10_CREATIVE_WORKFLOW.md) | Tác giả và AI có quyền gì, dàn ý duyệt theo level ra sao, và RAW/EDIT/PUBLIC của chương tách nhau thế nào? |\n| 11 | [Thuật ngữ sáng tác cốt lõi](11_CORE_CREATIVE_TERMINOLOGY.md) | Canon, idea, motif, phục bút, node/level dàn ý, Story Graph và World Timeline có nghĩa gì và khác nhau thế nào? |

## Ràng buộc AI và bảo mật

Xem [Ràng buộc dữ liệu và bảo mật phản hồi AI](09_AI_DATA_BINDING_AND_CONFIDENTIALITY.md) để biết cách Story Graph xác định node bắt buộc/khuyến nghị, cách server kiểm tra freshness/evidence và ranh giới cấm tiết lộ workflow nội bộ cho tác giả.

## Loại tài liệu vẫn được giữ riêng

- [`decisions/`](../decisions/): ADR bất biến, ghi lý do quyết định; không phải tài liệu chức năng song song.
- [`requirements/`](../requirements/): yêu cầu và backlog, có thể mô tả trạng thái mong muốn thay vì trạng thái đã chạy.
- [`operations/`](../operations/): runbook vận hành/phát hành.
- [`GPTs/`](../GPTs/): snapshot và artefact xuất cho dự án truyện, không phải cấu hình hệ thống.
- [`writing-intelligence/`](../writing-intelligence/): giấy phép, nguồn và thông báo bên thứ ba.
- `reports/`, `marketing/`, `analytics/`, `upgrade-document/`: bằng chứng hoặc tài liệu có mốc thời gian, không phải source-of-truth chức năng.

## Quy tắc cập nhật

1. Thay đổi luồng hiện hành phải sửa đúng một trong các tài liệu hệ thống trên.
2. Quyết định kiến trúc mới có thể thêm ADR, rồi liên kết ngược về tài liệu hệ thống liên quan.
3. Không tạo thêm spec/technical/writing guide mô tả lại cùng một luồng; dùng yêu cầu, ADR hoặc cập nhật trực tiếp bộ này.
