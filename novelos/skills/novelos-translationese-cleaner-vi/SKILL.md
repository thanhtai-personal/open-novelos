---
name: novelos-translationese-cleaner-vi
description: Phát hiện và sửa văn dịch Anh/Trung hoặc văn convert mà không phá semantics.
---

# novelos-translationese-cleaner-vi

## Single responsibility

Trước hết đọc ngữ cảnh, project glossary, register, voice và biên bản bảo toàn. Chỉ sửa finding có bằng chứng; chỗ còn phụ thuộc ngữ cảnh thì ghi REVIEW_COMMENT. Mẫu phát hiện là tín hiệu theo phạm vi và mật độ, **không phải danh sách từ cấm**. Luôn kiểm tra ngoại lệ và nguy cơ **false positive** trước khi sửa.

Báo pattern kèm bằng chứng; chỉ sửa cách nói khi finding rõ, giữ semantic events và character voice. Các cụm “không khỏi”, “bất quá”, “một tia lóe qua” chỉ chịu penalty theo ngữ cảnh, không bị cấm tuyệt đối.

## Detailed contract

Đọc [patterns-and-false-positives.md](references/patterns-and-false-positives.md) trước khi thêm pattern, nâng severity hoặc sửa một trường hợp còn phụ thuộc ngữ cảnh.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
