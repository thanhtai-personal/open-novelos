# Nguồn cho Vietnamese Writing Intelligence

Ngày audit: 2026-09-19. Registry máy đọc được nằm tại [sources.json](sources.json).

## Chính sách

- Repository hoặc Gist công khai không đồng nghĩa với quyền sao chép.
- Chỉ ingest code/data khi giấy phép của đúng revision đã được xác minh.
- Nguồn chưa rõ giấy phép chỉ được dùng để nghiên cứu ý tưởng; NovelOS tự viết rule và dữ liệu độc lập.
- Mọi lexical entry phải mang `sourceProvenance`; project glossary luôn có ưu tiên cao hơn.
- Bản phát hành này chỉ ingest 12 âm đọc cấp ký tự từ `hanviet-pinyin-wordlist` để kiểm chứng sáu từ ghép tiên hiệp. Nghĩa, register và hướng dẫn dùng từ vẫn là first-party curation.

## Kết quả audit

| Nguồn | Trạng thái giấy phép | Cách dùng hiện tại |
|---|---|---|
| `longhang2004/vietnamese-humanizer` | MIT đã xác minh từ `LICENSE` | Thích nghi có attribution: bảo toàn, mức can thiệp, pattern scope/false positive, benchmark |
| `thanhan-a17/vietnamese-writer-skill` | README ghi MIT nhưng thiếu `LICENSE` ở revision audit | Chỉ nghiên cứu ý tưởng, không copy |
| `sourman-dev` Gist | Chưa thấy license | Chỉ nghiên cứu register/xưng hô, không copy prompt |
| `Yinmu/writer-skill` | Có tuyên bố MIT nhưng thiếu `LICENSE` ở revision audit | Chỉ nghiên cứu mô hình feature, không copy |
| `hanviet-pinyin-wordlist` | MIT đã xác minh | Seed 12 âm đọc cấp ký tự cho sáu compound tiên hiệp, có provenance từng entry |
| `CVDICT` | CC BY-SA 4.0 đã xác minh | Chưa ingest; cần duyệt ranh giới share-alike |
| `go-hanviet` | MIT đã xác minh | Candidate tool; chưa tích hợp |
| `vntk/dictionary` | MIT đã xác minh | Candidate lexical validator; chưa tích hợp |
| HachimiMT, các Gist/dataset còn lại | Chưa xác minh đầy đủ | Bị chặn khỏi build và redistribution |

## Quy tắc cập nhật

Khi đưa một nguồn vào build, phải khóa revision, lưu bằng chứng license, ghi file đã dùng, phép biến đổi, yêu cầu attribution và trạng thái redistribution trong `sources.json`. Nếu dữ liệu được trộn, mỗi entry vẫn phải truy ngược được về source ID cụ thể.
