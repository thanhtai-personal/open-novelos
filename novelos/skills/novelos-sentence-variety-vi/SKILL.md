---
name: novelos-sentence-variety-vi
description: Giảm lặp cấu trúc câu mà không xáo trộn nghĩa hoặc nhịp có chủ ý.
---

# novelos-sentence-variety-vi

## Single responsibility

Theo dõi kiểu mở câu, chủ ngữ, liên từ và nhịp kết. Chỉ thay khi lặp gây đơn điệu; giữ điệp cấu trúc có chức năng tu từ.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
