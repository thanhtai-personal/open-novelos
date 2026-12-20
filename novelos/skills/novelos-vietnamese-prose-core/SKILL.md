---
name: novelos-vietnamese-prose-core
description: Lõi văn xuôi tiếng Việt tự nhiên cho bước VIETNAMESE_FINAL / POLISH.
---

# novelos-vietnamese-prose-core

## Single responsibility

Chỉ kích hoạt cho tác vụ viết, nhận xét hoặc sửa văn xuôi tiếng Việt. Trước khi can thiệp, lập **biên bản bảo toàn** gồm canon, sự kiện, POV knowledge, quan hệ, tên riêng, thuật ngữ project, giọng nhân vật và outcome phải giữ.

Trong POLISH, dùng biên bản để đối chiếu từng chỗ sửa: nêu bằng chứng và tác động, chỉ sửa lỗi có thật và chọn mức can thiệp thấp nhất đủ sửa lỗi; không tự thêm sự kiện. Mỗi đoạn phải kết thúc ở một output mode: **NO_CHANGE**, **REWRITE**, **REVIEW_COMMENT** hoặc **NEEDS_AUTHOR_DECISION**.

Giữ cú pháp tiếng Việt tự nhiên, liên kết đoạn, nhịp đọc và sắc thái hội thoại. Giảm lặp chủ ngữ, cấu trúc dịch, văn giải thích và trạng từ thừa. Không chọn thể loại, thêm worldbuilding, đổi voice profile, canon, sự kiện, POV hay outcome.

## Detailed contract

Đọc [preservation-and-intervention.md](references/preservation-and-intervention.md) khi cần lập biên bản, phân mức can thiệp hoặc chọn output mode.

## Authority boundary

Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.

## Conflict order

Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.
