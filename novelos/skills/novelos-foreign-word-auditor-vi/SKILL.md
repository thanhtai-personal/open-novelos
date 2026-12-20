---
name: novelos-foreign-word-auditor-vi
description: Phân loại từ ngoại ngữ trước khi giữ, Việt hóa hoặc giải nghĩa.
---

# novelos-foreign-word-auditor-vi

## Single responsibility

Phân loại KEEP, LOCALIZE, GLOSS, WORLD_TERM, CHARACTER_SPEECH hoặc TECHNICAL_REQUIRED. Không tự thay line, route, node, buffer, manifest, network hay thuật ngữ tương tự khi project glossary và context chưa xác định nghĩa.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
