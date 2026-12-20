---
name: novelos-dialogue-naturalness-vi
description: Giữ hội thoại Việt tự nhiên, có ý ngầm và khác biệt giọng nhân vật.
---

# novelos-dialogue-naturalness-vi

## Single responsibility

Kiểm tra mục đích lượt lời, xưng hô, mức trực tiếp, khoảng lặng và phản ứng. Không dùng thoại để đọc lại exposition mà người nghe đã biết.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
