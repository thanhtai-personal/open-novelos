---
name: novelos-vietnamese-word-choice
description: Chọn từ theo nghĩa, sắc thái, register, thời đại, nhân vật và độ lặp.
---

# novelos-vietnamese-word-choice

## Single responsibility

Đánh giá từ theo nghĩa, sắc thái, register, thời đại, genre, người nói, cảnh và tần suất. Dùng thang L0 khẩu ngữ đến L5 thuật ngữ genre; cấp cao hơn không mặc nhiên hay hơn. Project glossary luôn thắng đề xuất generic.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
