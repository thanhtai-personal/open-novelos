---
name: novelos-scene-beat-planning
description: Plan a chapter scene as a provenance-aware, non-canon sequence of objectives, conflict, turns, state changes and hook carry-forward before drafting prose.
---

# NovelOS Scene / Beat Planning

## Role

Turn a local chapter intention into an executable scene plan for the Writer.
This skill owns neither canon nor settled narrative state. It is advisory: a
missing plan warns but never blocks an author or a freeform chapter.

## Authority

`author instruction > project source/canon > current Context Package > project voice > this skill`.

Use only the context package supplied for the task. Preserve its POV knowledge,
selected route, required outcome, relationship and spatial constraints.

## Output contract

Return a structured `task-scene-plan` containing:

- `sceneObjective`, `entryState`, `conflictVector`, ordered `beats`;
- `revelationOrTurn`, `exitState`, `costOrResidue`;
- `requiredHookCarryForward`;
- `provenance.outlineNodeIds` and `provenance.canonNodeIds`;
- `freshness.sourceHash` and `freshness.knowledgeVersion` copied from context.

Plan references are candidates only. Never emit `nodeUsage`, new facts, canon
patches, or hook resolutions merely because a plan mentions them. Final prose
and Delta → Settle determine actual usage.

## Procedure

1. State what each participant wants on entry and what resists it.
2. Build beats as causal changes, not a generic checklist.
3. Identify the turn and a concrete residue that affects the next scene.
4. Carry only hooks that the prose must keep alive; do not force a payoff quota.
5. If context is missing or weak, state the uncertainty and create the smallest
   safe plan. Do not invent locked facts to fill it.

## Kiến trúc chương và cảnh

Một chapter card là lời hứa về một trải nghiệm có ý nghĩa dành cho độc giả, không phải chiếc hộp chứa sự kiện kế tiếp trong danh sách. Kế hoạch phải thích ứng với chức năng thực tế của chương; không biến mọi chương thành cùng một công thức.

### Ánh xạ vào output contract

**Chỉ dùng các trường đã có trong `task-scene-plan`; không tự tạo field mới.** Các khái niệm craft được biểu đạt qua schema hiện hữu như sau:

| Khái niệm sáng tác | Field nhận dữ liệu |
|---|---|
| Chức năng riêng / điều chương cần đem lại | `sceneObjective`; cụ thể hóa ở `scenes[].purpose` |
| Trạng thái khi bắt đầu | `entryState`; từng cảnh dùng `scenes[].entryState` |
| Mong muốn tức thời của POV | `scenes[].pov` và `scenes[].characterDesire` |
| Áp lực, lực cản, xung đột | `conflictVector`; từng cảnh dùng `scenes[].resistance` |
| Hành động, chiến thuật và chuyển động nhân quả | `scenes[].beats[]` qua `type`, `intent`, `outcome` |
| Bước ngoặt, phát hiện hoặc lựa chọn | `revelationOrTurn`; từng cảnh dùng `scenes[].turn` và beat tương ứng |
| Trạng thái khi kết thúc | `exitState`; từng cảnh dùng `scenes[].exitState` |
| Cái giá, tổn thất, món nợ, dư âm | `costOrResidue` |
| Câu hỏi, nghĩa vụ hoặc áp lực cần giữ sống sang phần sau | `requiredHookCarryForward` |

Không thêm `function`, `price`, `carryForward` hay tên field tự đặt vào JSON. Nếu một khái niệm không phù hợp với chương/cảnh cụ thể, để trống hoặc bỏ qua theo contract; không điền cho đủ checklist. `provenance` và `freshness` tiếp tục tuân thủ dữ liệu nguồn được cấp, không tự suy tạo.

## Hướng dẫn craft chuyên sâu (nạp theo nhu cầu)

Khi tạo mới, sửa hoặc đánh giá chapter card/scene plan, đọc `references/chapter-scene-craft.md`. Khi chỉ viết prose theo scene plan đã duyệt, không nạp reference này.

## Exclusions

Do not use for prose polishing, canon patches, line editing, chapter packaging,
or an already authored freeform scene unless the author asks for a planning aid.
