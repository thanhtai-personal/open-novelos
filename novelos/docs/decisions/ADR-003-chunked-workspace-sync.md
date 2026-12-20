# ADR-003: Chunk upload cho Local → Cloud sync

## Status

Accepted

## Date

2026-09-06

## Context

Một record Local có thể lớn hơn giới hạn JSON mặc định của Express. File canon `005_Ho_So_Dia_Ly_The_Gioi.md` tạo request khoảng 158 KB và từng bị trả `request entity too large`, khiến lượt sync chỉ hoàn thành một phần và không tạo được common base.

Chỉ tăng body limit không đủ an toàn và không giải quyết các record tiếp tục tăng kích thước.

## Decision

- Request record không quá 80 KB tiếp tục dùng endpoint upsert trực tiếp.
- Request lớn hơn 80 KB được client mã hóa UTF-8, chia thành các chunk 48 KB và gửi tuần tự bằng upload ID ngẫu nhiên.
- Mỗi chunk mang `syncId`, chỉ số, tổng số chunk và SHA-256 của toàn payload. Chunk là idempotent và lỗi mạng/`408`/`429`/`5xx` được thử lại tối đa ba lần.
- Server lưu chunk tối đa một giờ trong bảng staging chỉ dành cho service role. Upload bị giới hạn 256 chunk và payload đã ghép tối đa 8 MB.
- Endpoint finalize chỉ gọi record upsert sau khi đủ chunk, đúng thứ tự, đúng SHA-256 và payload qua lại DTO validation. Vì vậy Cloud không nhận record nửa vời.
- Khi người dùng chủ động chọn một chiều, phía nguồn là authority cho các bản sao chưa có common base: `Local → Cloud` ghi Local lên Cloud; `Cloud → Local` ghi Cloud về Local. Chế độ hai chiều vẫn đưa trường hợp này vào Conflict Inbox.

API bổ sung:

- `POST /api/v1/workspaces/cloud/:projectRef/records/chunks`
- `POST /api/v1/workspaces/cloud/:projectRef/records/chunks/finalize`

## Alternatives considered

### Chỉ tăng JSON body limit

Giữ tương thích cho client cũ nhưng không phải chiến lược dài hạn: request vẫn tăng theo kích thước record và gây áp lực bộ nhớ theo một khối lớn.

### Tách một file canon thành nhiều record nghiệp vụ

Không chọn vì chunk ở đây là chi tiết vận chuyển. Việc tự chia canon sẽ làm thay đổi sourceRef, syncId và ngữ nghĩa source-of-truth của tác giả.

## Consequences

- Deployment server phải apply migration `015_workspace_sync_chunk_uploads.sql` trước khi client mới upload record lớn.
- Body limit server đặt rõ ở 512 KB để hỗ trợ client cũ và vẫn trả đúng HTTP `413` khi vượt ngưỡng.
- Chunk upload có thể để lại staging data khi client đóng giữa chừng; dữ liệu này hết hạn sau một giờ và được dọn ở lượt upload kế tiếp.
- Việc chọn hướng sync là hành động xác nhận authority; không có background sync và chế độ hai chiều không tự đoán xung đột nội dung.
