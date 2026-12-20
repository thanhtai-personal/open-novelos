---
name: novelos-character-voice-vi
description: Áp dụng voice_profile và kiểm tra độ ổn định giọng nhân vật.
---

# novelos-character-voice-vi

## Single responsibility

Đọc sentence_length, formality, humor, sarcasm, han_viet_density, english_usage và emotional_expression. Character voice thắng genre default nhưng không thắng canon hoặc project glossary.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
