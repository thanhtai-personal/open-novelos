# ADR-007: Tách AI credit hệ thống và giới hạn GPT ngoài

## Status

Accepted

## Date

2026-09-12

## Context

NovelOS hỗ trợ Ollama Local và muốn mở thêm provider remote. Người dùng cần hai lựa
chọn cho remote AI: tự dùng API key của họ hoặc mua credit do NovelOS vận hành. Hệ
thống hiện đã có `wallets`/`wallet_transactions` cho việc mở chương độc giả; dùng
chung ledger sẽ làm lẫn hai loại sản phẩm và khó đối soát. Local Studio cũng có thể
đọc filesystem, trong khi production Cloud không thể đọc máy cá nhân.

Tác giả còn muốn ghim GPT URL của riêng mình trong Studio. URL bên ngoài có thể bị
chặn iframe bởi CSP/X-Frame-Options và không được cấp quyền ghi canon cho NovelOS.

## Decision

1. Ollama Local là mode miễn phí, chỉ chạy qua Local Studio/Local Agent.
2. Remote AI có `byok` và `platform_credits`; platform credit luôn yêu cầu đủ số dư
   và acknowledgement của beta disclaimer trước khi chạy.
   `platform_credits` mặc định bị tắt cho tới khi server có platform API key; UI chỉ
   hiển thị đây là future feature trong thời gian đó.
3. AI credit có account/package/transaction/usage ledger riêng, không tái sử dụng
   reader wallet.
4. Platform provider secrets chỉ nằm server-side; BYOK production được vault hóa
   hoặc dùng trong request, không trả raw key về browser.
5. Cloud gateway chỉ xử lý Cloud project/snapshot. Local source tiếp tục chạy local.
6. GPT URL lưu theo project sau URL policy; GPT chỉ mở ở tab mới, không nhúng iframe,
   không truyền secret hoặc quyền ghi canon. Quyết định này thay thế phương án iframe
   ban đầu vì các nền tảng GPT chặn nhúng và gây vùng trắng trong Studio.

## Alternatives considered

### Dùng chung reader wallet

- Ưu: ít bảng và code hơn.
- Nhược: lẫn sản phẩm đọc chương với AI, khó hoàn tiền/đối soát và khó áp giá provider.
- Từ chối: hai balance phục vụ hai mục đích khác nhau.

### Chỉ dùng API key chung của NovelOS

- Ưu: trải nghiệm đơn giản.
- Nhược: NovelOS gánh chi phí, abuse, chargeback, secret breach và chất lượng provider.
- Từ chối: chỉ cung cấp sau khi gateway, ledger và giới hạn chi phí hoàn chỉnh.

### Cho iframe mọi URL tùy ý

- Ưu: linh hoạt.
- Nhược: XSS/phishing, CSP không tương thích và URL có thể trỏ vào mạng nội bộ.
- Từ chối: HTTPS + host policy và chỉ mở ở tab mới, không nhúng.

## Consequences

- Cần migration/RPC và API riêng cho AI credit.
- UI phải hiển thị cảnh báo Platform Credits chưa ổn định và không khuyến khích dùng;
  credit/token đã mua có thể không được hoàn lại khi provider hoặc cơ chế tính phí lỗi.
- Production remote AI cần server/gateway có khả năng chạy job và đọc Cloud snapshot.
- GPT mở ở nền tảng riêng bằng link ngoài; NovelOS không lưu lịch sử chat GPT.
- Tính năng BYOK giảm chi phí vận hành nhưng vẫn cần secret handling, audit và rate limit.
