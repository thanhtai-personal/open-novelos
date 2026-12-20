# Bảo toàn và mức can thiệp

## Biên bản bảo toàn

Trước DIAGNOSE hoặc REWRITE, ghi ngắn gọn những gì không được thay đổi: canon, chuỗi sự kiện, thứ tự nguyên nhân–kết quả, giới hạn tri thức của POV, quan hệ, tên riêng, thuật ngữ project, xưng hô có chủ ý, giọng nhân vật và outcome cảnh. Nếu đầu vào mâu thuẫn hoặc thiếu dữ kiện để giữ các mục này, trả về NEEDS_AUTHOR_DECISION.

## Mức can thiệp

1. NO_CHANGE — câu đã tự nhiên và đúng mục đích; không sửa chỉ để tạo khác biệt.
2. REVIEW_COMMENT — có rủi ro nhưng ý định tác giả hoặc ngữ cảnh chưa đủ rõ.
3. REWRITE — lỗi đã có bằng chứng và có thể sửa mà không vi phạm biên bản.
4. NEEDS_AUTHOR_DECISION — mọi phương án hợp lý đều làm thay đổi nghĩa, canon, voice hoặc lựa chọn sáng tác.

Luôn chọn mức thấp nhất đủ giải quyết vấn đề. Mỗi finding cần pattern, evidence, scope và impact; chỉ sửa finding đã rõ. Không dùng việc làm mượt câu làm lý do đổi sự kiện.

## Nguồn phương pháp

Contract này được NovelOS viết lại và điều chỉnh từ các khái niệm preservation ledger, intervention level và output mode của `longhang2004/vietnamese-humanizer` (MIT). Xem provenance và giấy phép tại `docs/writing-intelligence/SOURCES.md` và `THIRD_PARTY_NOTICES.md`.
