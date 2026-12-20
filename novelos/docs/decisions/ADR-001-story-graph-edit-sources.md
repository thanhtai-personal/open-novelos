# ADR-001: Lưu chỉnh sửa Story Graph bằng source riêng theo node và edge

## Trạng thái

Accepted

## Ngày

2026-08-20

## Bối cảnh

`.novelos/state/graph/story-graph.json` là projection có thể tái dựng. Nếu Studio ghi trực tiếp vào file này thì lần sync kế tiếp sẽ làm mất thay đổi, knowledgeVersion không phản ánh đúng source và Ollama có thể đọc graph cũ.

Graph cũng chứa nhiều loại node với owner khác nhau: node cấp file, outline arc trong Markdown, chapter, phục bút và record runtime. Việc bắt UI sửa trực tiếp mọi định dạng owner sẽ ghép form graph với nhiều parser không cùng contract và khiến một thao tác nhỏ có thể ghi lại cả file Canon lớn.

## Quyết định

Studio ghi mỗi mutation do tác giả xác nhận thành một source JSON độc lập:

```text
story-graph/nodes/<stable-name>.json
story-graph/edges/<stable-name>.json
```

Mỗi file dùng schema `story-graph-source/v1` và chứa một thao tác `upsert` hoặc `delete`. `delete` là tombstone; nó xóa entity khỏi projection nhưng không xóa source owner gốc. Khi xóa node qua Studio, mutation đồng thời ghi tombstone riêng cho mọi cạnh incident.

`story-graph/` luôn tham gia source fingerprint. Sync đọc các record này sau các source/runtime layer hiện có, áp dụng chúng trước validation rồi ghi projection mới. UI không ghi trực tiếp vào `.novelos/state/graph/story-graph.json`.

Form node giữ các trường identity chung (`id`, `kind`, `subtype`, `label`, `status`) và suy control cho `data` từ kiểu giá trị thật. Node mới dùng template theo `kind`; thuộc tính chưa biết vẫn đi qua control text/list/JSON tổng quát.

## Phương án đã cân nhắc

### Chỉ sửa state React Flow

- Ưu: triển khai ngắn.
- Nhược: mất khi reload, không đổi knowledgeVersion và Ollama không nhìn thấy.
- Không chọn vì không tạo ra chức năng chỉnh sửa thật.

### Ghi trực tiếp projection runtime

- Ưu: graph đổi ngay.
- Nhược: sync ghi đè, phá nguyên tắc source-of-truth.
- Không chọn.

### Sửa trực tiếp từng owner Markdown/JSON

- Ưu: không có lớp override.
- Nhược: mỗi node kind cần transaction/parser riêng; nhiều semantic node dùng chung một file lớn; xóa node có thể đồng nghĩa xóa dữ liệu Canon ngoài phạm vi.
- Chưa chọn cho editor graph tổng quát. Các editor chuyên domain vẫn có thể sửa owner gốc.

## Hệ quả

- Mỗi node/edge chỉnh từ graph có source nhỏ, độc lập và review được bằng Git.
- Mọi mutation phải chạy sync; UI chỉ báo thành công sau khi re-index hoàn tất.
- Node đã chỉnh giữ provenance owner gốc và thêm `provenance.editorSourceFile`.
- Tombstone có thể được hoàn tác bằng cách xóa/revert file source tương ứng.
- Source owner gốc và graph edit source có thể khác nhau; graph edit source là authority của projection cho các trường đã upsert. Editor chuyên domain vẫn là nơi thích hợp để sửa cấu trúc nội dung dài.
