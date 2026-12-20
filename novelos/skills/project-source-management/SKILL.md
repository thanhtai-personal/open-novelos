---
name: novelos-project-source-management
description: NovelOS system process skill for editing long-form fiction source safely: reload current owner files, classify impact, synchronize canon/timeline/characters/outlines, preserve source authority, manage state, and create clean repository-root patches. Use for canon edits, source updates, structural moves, conflict audits, patch creation, and git-apply troubleshooting.
---

# NovelOS Project Source Management

## Vai trò

Skill này quản **cách sửa source truyện dài**, không quyết định nội dung canon.

Authority:

`author instruction > current project source owner > project override > global process`

## Khi dùng

Dùng khi task có một trong các hành động:

- cập nhật source/canon;
- sửa outline rồi ghi ngược vào owner;
- thêm/xóa/đổi tên nhân vật hoặc thế lực;
- đồng bộ timeline/cảnh giới/công pháp;
- di chuyển source ownership;
- tạo hoặc sửa git patch;
- xử lý conflict/broken reference;
- thay đổi global/project rule.

## Quy trình

1. Reload file hiện hành và owner liên quan; không sửa từ trí nhớ.
2. Xác định source-of-truth và các projection/dependency.
3. Phân loại tác động: `Cosmetic | Clarification | Expansion | Canon Change | Retcon | Structural Move | Rule Update`.
4. Sửa owner trước, projection sau.
5. Không để hai owner cùng quyền cho một dữ kiện sau migration.
6. Entity mới phải vào đúng vùng source của project và được nối index/graph nếu contract yêu cầu.
7. Không sửa runtime cache như nguồn thật; cache phải tái dựng từ filesystem.
8. Chạy structural health/architecture checks phù hợp.
9. Patch phải sinh tương đối từ repo root nếu người dùng sẽ `git apply` ở repo root; kiểm `--whitespace=error-all`.
10. Báo trung thực check nào đã chạy, check nào chưa chạy và blocker môi trường nếu có.

## Idea management

Ý tưởng chưa được adopt là **creative backlog**, không phải canon.

Khi project có `ideas/`:
- một idea quan trọng nên có ID/file ổn định;
- registry chỉ index, không sở hữu story truth;
- trạng thái tối thiểu: `NEW / CANDIDATE / ADOPTED / PARKED / REJECTED`;
- `ADOPTED` phải trỏ tới owner/outline đã nhận implementation; owner đó thắng idea record;
- idea bị bỏ phải `PARKED / REJECTED / delete`, không để lẫn với CURRENT outline;
- task outline nên nạp idea `CANDIDATE` đúng scope **sau khi** đã nạp hard canon;
- không tự promote một `OPEN hook` thành idea implementation nếu source chưa có phương án sáng tác cụ thể.

CRUD có thể là source-side hoặc CLI, nhưng mọi thay đổi idea vẫn phải đi qua Git/source discipline như file project khác.

## Canon boundary

Global process không được:
- tự đổi canon vì “hợp lý hơn”;
- dùng status/cache cũ để ghi đè owner hiện tại;
- biến đề xuất chưa được tác giả chốt thành source;
- sửa file ngoài phạm vi chỉ để làm diff đẹp;
- xóa dữ liệu bị quarantine để làm health xanh.

## References

- `references/reload-discipline.md`
- `references/canon-sync.md`
- `references/patch-discipline.md`
- `references/state-and-sync-model.md`
