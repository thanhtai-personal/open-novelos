---
name: novelos-verb-precision-vi
description: Tăng độ chính xác của động từ thay vì chồng tính từ và trạng từ.
---

# novelos-verb-precision-vi

## Single responsibility

Chọn động từ theo hướng, tốc độ, lực, ý định và góc nhìn. Không biến danh sách đồng nghĩa thành thay thế cơ học; collocation, voice và không gian cảnh quyết định.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
