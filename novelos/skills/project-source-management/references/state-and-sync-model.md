# State and Sync Model

## Mục đích

Giữ sự thật dự án nằm trong source, outline, timeline và prose mà không tạo một tầng trạng thái nháp song song với dữ kiện.

## Quyền của dữ kiện

- Dữ kiện đã ghi trong source là dữ liệu hiện hành theo file chủ quản.
- Ý tưởng chỉ trong chat chưa phải source; chỉ nhập khi người dùng cho phép cập nhật source.
- `SYNCED` có thể dùng trong báo cáo kỹ thuật để nói đã đồng bộ file chủ quản, không phải nhãn hiệu lực của dữ kiện.
- Khi có hai dữ kiện mâu thuẫn, dữ kiện cập nhật sau thắng; cùng task phải sửa/gộp nguồn cũ và các nguồn đối chiếu trực tiếp.
- Một trường ghi rõ chưa xác định vẫn là khoảng trống có chủ ý, không được lấp bằng suy đoán.

## Chapter state

Nếu quản lý chương, nên phân biệt:

- `planned`: có plan.
- `drafted`: có bản nháp.
- `revised`: đã sửa văn/cấu trúc.
- `canon-checked`: đã kiểm canon.
- `confirmed`: người dùng chốt.
- `synced`: các hệ quả đã cập nhật vào timeline/outline/hồ sơ.

## Báo cáo cập nhật

Sau mỗi lượt cập nhật source, nên nói rõ:

- Nội dung nào đã nhập source.
- Nội dung nào còn là khoảng trống dữ kiện.
- Mâu thuẫn nào đã được sửa hoặc vì sao cần người dùng quyết định.
- File chủ quản nào đã được sửa.
- File nào cần kiểm tiếp.
