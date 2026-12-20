# Patch Discipline

## Mục đích

Quy định cách tạo patch an toàn cho repo truyện, tránh lỗi `patch does not apply`, đổi line ending hoặc đè mất ý cũ.

## Nguyên tắc

- Patch phải nhỏ, rõ mục tiêu, ít file.
- Không format lại toàn bộ file.
- Không đổi line ending toàn file.
- Không tự ý cleanup chính tả/khoảng trắng hàng loạt nếu không được yêu cầu.
- Không tạo file mới nếu file cùng tên đã tồn tại trong working directory.

## Trước khi tạo patch

Kiểm:

- File có tồn tại không.
- Đoạn cần sửa có đúng context không.
- Patch cũ đã apply một phần chưa.
- Người dùng có sửa file sau khi patch được tạo không.
- Repo đang dùng LF/CRLF/mixed.
- Có trailing whitespace không.

## Khi patch lỗi

Nếu gặp:

```txt
error: file already exists in working directory
error: patch failed
error: patch does not apply
```

Nguyên nhân thường là patch tạo trên base khác, file mới đã tồn tại, context dòng không khớp, patch trước apply một phần, source đã sửa sau patch hoặc whitespace/line ending lệch.

## Lệnh kiểm tra

```bash
git status --short
git diff --check
git diff --stat
git apply --check path/to/patch.patch
git ls-files --eol
```

## Mẫu phản hồi khi tạo patch

```md
## Mục tiêu patch

## File ảnh hưởng

## Mức độ thay đổi

## Patch

## Lệnh apply

## Lưu ý
```
