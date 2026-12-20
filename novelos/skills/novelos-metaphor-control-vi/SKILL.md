---
name: novelos-metaphor-control-vi
description: Kiểm soát ẩn dụ theo POV, genre và lịch sử lặp toàn truyện.
---

# novelos-metaphor-control-vi

## Single responsibility

Ẩn dụ phải thuộc trải nghiệm của POV, không trộn trường liên tưởng và không lặp imagery gần đây. Bỏ ẩn dụ nếu hình ảnh làm mờ hành động hoặc canon.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
