# Pattern và false positive

## Cách đánh giá

Một từ hoặc cụm từ không tự động là lỗi. Mỗi finding cần đủ: pattern, câu làm bằng chứng, phạm vi ảnh hưởng, mật độ lặp, register dự kiến, ngoại lệ đã kiểm tra và tác động lên người đọc. Chỉ nâng severity khi nhiều tín hiệu cùng xuất hiện hoặc cấu trúc thực sự làm câu xa lạ với tiếng Việt trong ngữ cảnh đó.

## Ngoại lệ bắt buộc kiểm tra

- Tên riêng, thuật ngữ canon và project glossary.
- Giọng nhân vật, lời trích dẫn, văn bản trong thế giới truyện và UI có chủ ý.
- Điệp cấu trúc có chức năng tu từ.
- Cổ phong, kỹ thuật hoặc khẩu ngữ đã được scene/profile yêu cầu.
- Cụm quen dùng tự nhiên dù bề mặt giống một pattern dịch.

Nếu chưa phân biệt được dụng ý với lỗi, dùng REVIEW_COMMENT hoặc NEEDS_AUTHOR_DECISION. Pattern không phải blacklist và không được dùng để thay từ đồng nghĩa hàng loạt.

## Nguồn phương pháp

Quy tắc scope, aggregation, exception và false-positive này là bản thích nghi có attribution từ `longhang2004/vietnamese-humanizer` (MIT), được viết lại cho bước VIETNAMESE_FINAL / POLISH của NovelOS. Xem `docs/writing-intelligence/SOURCES.md` và `THIRD_PARTY_NOTICES.md`.
