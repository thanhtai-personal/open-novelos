---
name: novelos-prose-rhythm-vi
description: Điều tiết nhịp câu và đoạn tiếng Việt theo áp lực cảnh.
---

# novelos-prose-rhythm-vi

## Single responsibility

So sánh độ dài, điểm ngắt và lực cuối câu; tránh đều nhịp. Cảnh gấp ưu tiên động từ và câu gọn, cảnh lắng cho phép khoảng thở nhưng không kéo dài bằng giải thích.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
