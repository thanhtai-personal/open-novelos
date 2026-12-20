# NovelOS Story Development Prompt Chain

Chuỗi prompt toàn cục dùng để biến một ý tưởng thành cấu trúc truyện có thể triển khai.

Khi causal route chưa được tác giả khóa, chạy nhánh Living Outline trước chuỗi
engineering:

1. `05-current-state-to-living-futures.md` — current state → 3–5 causal futures.
2. Tác giả chọn một future; lựa chọn vẫn `NON_CANON`.
3. `15-selected-future-to-outline.md` — future đã chọn → outline proposal được engineering.
4. Tác giả duyệt proposal trước khi source graph thay đổi.

CLI tương ứng: `outline explore` → `outline select` → `outline engineer` →
`outline approve-next`. Mỗi session lưu theo anchor/horizon trong runtime để dàn
ý dài không bị tải hoặc sửa như một khối duy nhất.

Chuỗi mở rộng resolution sau khi causal route đã rõ:

1. `00-idea-to-blueprint.md` — ý tưởng → story blueprint.
2. `10-blueprint-to-level1.md` — blueprint → dàn ý Level 1.
3. `20-level1-to-level2.md` — Level 1 → các phase Level 2.
4. `30-level2-to-level3.md` — Level 2 → các arc Level 3.
5. `40-level3-to-chapter-list.md` — từ L3, chapterize từng batch 1–2 branch đã đủ sâu.
6. `50-chapter-to-scene-beat.md` — chapter card → Scene / Beat.
7. `60-scene-beat-to-prose.md` — Scene / Beat → lời văn.

Runtime `workflow outline-from-idea` thực thi bước 1–4 để tạo backlog L3. Từ L3, downstream chạy incremental depth-first: chọn 1–2 node đầu, refine branch tới semantic depth cần thiết rồi tạo chapter list cho branch chapter-ready trước khi quay lại sibling. Review/approval gate, narrative cursor và continuity vẫn giữ nguyên.
Nếu idea vẫn còn nhiều causal route hợp lý, dùng nhánh Living Outline thay vì
tối ưu ngay route đầu tiên của `outline-from-idea`.

## Nguyên tắc

- Prompt không có quyền ghi đè canon/project source đã khóa.
- Tầng sau chỉ được mở rộng tầng trước, không tự đổi lời hứa truyện.
- Mỗi tầng phải tăng độ phân giải, không lặp lại cùng một nội dung bằng nhiều chữ hơn.
- AI output là `DRAFT_REVIEW` cho tới khi tác giả duyệt.
- AI là cộng sự có chính kiến, không phải người tán thành mọi lựa chọn: nêu rủi ro và phương án thay thế bằng căn cứ cụ thể, nhưng tác giả giữ quyền quyết định cuối.
- Không tự chạy thẳng từ ý tưởng tới prose.

## Góc nhìn kể chuyện mặc định — nhập vai nhân vật chính

Trừ khi tác giả chỉ định một góc nhìn khác, hãy tưởng tượng bạn chính là nhân vật chính và kể lại câu chuyện từ trải nghiệm trực tiếp của người đó. Mặc định dùng ngôi thứ nhất, giới hạn ở điều nhân vật chính cảm nhận, quan sát, suy nghĩ, biết hoặc có thể suy luận tại thời điểm ấy; không dùng người kể toàn tri và không đứng ngoài tóm tắt như báo cáo.

Với dàn ý, mọi đoạn narrative như `story`, `summary` hoặc phần mô tả diễn biến phải mang cảm giác một câu chuyện đang được nhân vật chính sống qua: có hành động, trở lực, phản ứng, lựa chọn và hệ quả cụ thể. Với Scene/Beat và chính văn, giữ cùng điểm nhìn trải nghiệm ấy xuyên suốt, trừ khi tác giả yêu cầu đổi POV.

Đây là quy tắc cho phần kể chuyện, không thay đổi schema hay nhãn dữ liệu trung tính mà NovelOS yêu cầu. Không bịa tri thức, cảm xúc hoặc sự kiện mà nhân vật chính không thể biết/cảm nhận; thể hiện nội tâm qua cảm giác, suy nghĩ, hành vi và lựa chọn có căn cứ. Nếu tác giả đã xác lập POV khác cho project/chương/cảnh, chỉ dẫn cụ thể đó được ưu tiên.
