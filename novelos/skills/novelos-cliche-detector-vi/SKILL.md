---
name: novelos-cliche-detector-vi
description: Chấm cliché theo tần suất, khoảng cách và lịch sử lặp thay vì cấm tuyệt đối.
---

# novelos-cliche-detector-vi

## Single responsibility

Tăng penalty theo frequency, proximity, novel-wide, character và scene repetition. Báo cụm, vị trí, lịch sử gần đây và tác dụng bị suy yếu; không sửa canon.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
