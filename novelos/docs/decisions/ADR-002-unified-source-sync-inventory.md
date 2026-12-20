# ADR-002: Dùng một source inventory cho mọi projection của Resync

## Trạng thái

Accepted

## Ngày

2026-09-04

## Bối cảnh

NovelOS từng dựng `source-index` từ `authorityRoots + chapterRoots`, nhưng dựng story index và knowledge manifest từ `storyGraph.sourceRoots + chapterRoots + story-graph + global skills`. Vì hai đường discovery độc lập, một lần `sync` có thể báo thành công dù số file giữa các projection khác nhau. Với Demo Story, story index đã có 1.301 file trong khi source index chỉ có 931 file; prompt điều phối chính và skill Story OS cũng chưa được khai báo làm source CURRENT.

Chỉ kiểm story graph không phát hiện được dạng lệch này: graph có thể phủ đủ tập file mà story index nhìn thấy nhưng tập đó vẫn khác source index hoặc knowledge manifest.

## Quyết định

- Hợp nhất discovery thành một inventory dùng chung: hợp của `authorityRoots`, `storyGraph.sourceRoots`, `chapterRoots`, `story-graph/`, global NovelOS skills và user skills.
- Áp dụng `storyRuntime.excludedSourceRoots` một lần tại inventory chung.
- Một lần `sync` truyền đúng cùng danh sách file cho source index và story index; knowledge manifest tiếp tục sinh từ story index.
- `sync` trả `coverage` gồm số file, file thiếu/thừa và hash lệch ở từng projection. Nếu coverage không đầy đủ, lệnh thất bại với `SOURCE_SYNC_COVERAGE_INCOMPLETE` thay vì trả `ok: true`.
- `doctor` tính lại cùng receipt và phát critical finding `SOURCE_SYNC_COVERAGE_INCOMPLETE` khi projection đã lưu không còn hội tụ.
- Story-graph JSON là source edit có version, vì vậy nằm trong inventory và source index dù không được tách thành Markdown sections.

## Phương án đã cân nhắc

### Giữ hai discovery path và chỉ so sánh count

- Ưu: thay đổi nhỏ.
- Nhược: hai tập khác nhau vẫn có thể trùng count; không phát hiện hash lệch.
- Không chọn vì không chứng minh được độ phủ.

### Quét toàn bộ project root

- Ưu: tự thấy mọi file mới.
- Nhược: đưa report lịch sử, task, website, server và projection trở lại retrieval truth; vi phạm source boundary.
- Không chọn. Source CURRENT phải tiếp tục được khai báo bằng root/file rõ ràng.

### Chỉ dùng `storyGraph.sourceRoots`

- Ưu: một danh sách ngắn.
- Nhược: bỏ qua authority root do workflow cũ hoặc tool khác khai báo.
- Không chọn; inventory dùng hợp hai nhóm root để migration không làm mất source.

## Hệ quả

- Các projection có cùng tập path và hash sau mỗi lần sync thành công.
- Thêm file dưới root đã khai báo được phủ tự động; thêm root/file CURRENT mới vẫn phải cập nhật config để không vô tình coi thư mục phần mềm hoặc lịch sử là story truth.
- Source index nay chứa cả virtual global/user skill và story-graph JSON. Resolver phải hiểu đường dẫn `@novelos/...` khi search/context đọc lại source.
- Coverage cấp file không đồng nghĩa mọi owner lớn đã được tách hết thành semantic child nodes. `GRAPH_SEMANTIC_DETAIL_PENDING` vẫn là backlog độ chi tiết graph độc lập với độ phủ source.
