# Reload Discipline

## Mục đích

Quy định cách reload source trước khi sửa, tránh lỗi tạo patch dựa trên bản cũ.

## Thứ tự ưu tiên khi đọc source

Khi có xung đột, ưu tiên theo thứ tự:

1. `skills/SKILL.md` và rule/agent instruction mới nhất.
2. File canon tổng.
3. File hệ thống tu luyện chính thức.
4. File lore thế giới.
5. File timeline.
6. File hồ sơ nhân vật.
7. Outline phần/chương.
8. Bản thảo chương.
9. Ghi chú nháp.
10. Nội dung trong chat chưa nhập source.

Nếu chat nói khác source, chat chỉ là đề xuất chưa chốt.

## Reload tối thiểu theo loại tác vụ

### Sửa hệ thống tu luyện

Đọc file hệ thống tu luyện, master lore, công đức/khí vận/nhân quả, cảnh giới/đạo quả và đoạn trực tiếp cần sửa.

### Sửa công pháp

Đọc file chứa công pháp, hệ thống tu luyện, nhân vật dùng công pháp, file Thiên Đạo/đại thế nếu công pháp liên quan cấp cao.

### Sửa timeline

Đọc timeline chính, outline phần liên quan, hồ sơ nhân vật liên quan và chương đã viết nếu có.

### Sửa nhân vật

Đọc hồ sơ nhân vật, timeline nhân vật, chương/outline nơi nhân vật xuất hiện và canon chủng tộc/phe phái/công pháp.

### Tạo patch kỹ thuật

Đọc file hiện tại, đoạn lân cận cần sửa, quy định line ending/trailing whitespace và lỗi `git apply` nếu có.

## Khi nào được tạo patch

Chỉ tạo patch khi có source hiện tại hoặc workspace hiện tại. Nếu chưa có, chỉ tạo đoạn đề xuất thủ công hoặc patch nháp có cảnh báo rõ.
