---
name: novelos-vietnamese-addressing
description: Chọn xưng hô tiếng Việt theo quan hệ, vị thế, cảm xúc, công khai và thời đại.
---

# novelos-vietnamese-addressing

## Single responsibility

Input gồm speaker, listener, tuổi, vai vế, thân tộc, quan hệ, cảm xúc, public/private, genre và era. Output self pronoun, listener pronoun, title, allowed alternates và forbidden alternates. Không đổi cặp xưng hô vô cớ.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
