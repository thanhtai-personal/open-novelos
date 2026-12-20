# Xianxia/Xuanhuan Source Pattern Router — atomic idea library

## Mục đích

Các pattern dùng cho retrieval hằng ngày được atomize thành idea item. Riêng
casebook nghiên cứu được tác giả duyệt có thể giữ trong reference dài để bảo
toàn chuỗi `tình tiết nhận diện → văn phong → kết luận craft`; casebook không
thay thế atomic retrieval.

Mỗi source pattern là một atom riêng trong:

`projects/demo-story/ideas/items/`

với:

- `Role = SOURCE_PATTERN`;
- `Pattern ID = FMR-01 / ZX-01 / ...`;
- metadata retrieval (`Motif families`, `Story functions`, `Pressure axes`, `Retrieval keys`, `Use when`, `Avoid when`);
- phần thân viết tự nhiên để tác giả đọc: source root, story engine, pressure, escalation, payoff, residue, adaptation, failure mode, outline prompts.

Đây là **craft reference / non-canon / non-blocking**.

Corpus 13 tác phẩm duyệt ngày `2026-09-08` nằm ở ba casebook:

- `comparative-casebook-void-rule-worlds.md`;
- `comparative-casebook-cultivation-civilizations.md`;
- `comparative-casebook-primordial-cosmologies.md`.

Khi cần dùng tên arc/cảnh làm evidence, đọc thêm
`recognizable-plot-prose-study-protocol.md`. Evidence được giữ trong research;
output truyện không được đổi tên rồi chép lại sequence.

## Cách AI/RAG dùng — đọc ít trước, mở sâu sau

Không đọc toàn bộ thư mục `ideas/items/` và không nạp 69 pattern cùng lúc.

```powershell
npm run novel -- idea search --role SOURCE_PATTERN --query "bí cảnh xung đột tài nguyên nội bộ" --limit 6
npm run novel -- idea show --id IDEA-0037
```

Luồng khuyến nghị:

`query task → compact retrieval index → top-k pattern IDs → mở 2–5 item cần thiết → đối chiếu owner CURRENT → mới sáng tạo`

`idea search` chỉ trả metadata + summary compact. `idea show` mới trả full body.

## Cách tác giả đọc trong NovelOS

Mở **Ideas**:

1. chọn vai trò `Mẫu tham chiếu / Source pattern`;
2. lọc theo tên, source work, motif family, story function hoặc retrieval key;
3. mở từng card để đọc phần giải thích đầy đủ;
4. có thể chỉnh metadata hoặc nội dung ngay trên card.

Dữ liệu cho tác giả và dữ liệu cho AI là **cùng một source file**. Không duy trì hai bản dễ drift.

## Corpus hiện tại

69 pattern atoms được rút từ 16 corpus cùng một thẻ tổng hợp phản hồi tác giả:

- Phàm Nhân Tu Tiên Truyện;
- Tru Tiên;
- Tiên Nghịch;
- Đấu Phá Thương Khung;
- Nhất Niệm Vĩnh Hằng;
- Xích Tâm Tuần Thiên;
- Kiếm Lai;
- Huyền Giám Tiên Tộc;
- Tu Tiên Môn Phái Chưởng Môn Lộ;
- Mục Thần Ký;
- Hoàn Mỹ Thế Giới;
- Già Thiên;
- Quỷ Bí Chi Chủ.
- Từ Luyện Đan Tông Sư Bắt Đầu;
- Shadow Slave;
- Ta Sư Huynh Thật Vững Vàng;
- `NXLH-01` — tổng hợp phản hồi tác giả về thế giới có lịch sử sống, không vận hành quá sạch.

Đợt bổ sung `2026-08-30` gồm các pattern `TLDTS-01..02`, `SS-01..02`, `CXT-06..07`, `FMR-05..07`, `TSH-01..02`, `ZX-05` và `NXLH-01`. Chúng là motif trừu tượng; không cấp quyền sao chép tên riêng, tình tiết nhận diện hoặc giọng văn của nguồn.

Research provenance nằm tại:

- `references/research-provenance.md`;
- research project ngày `2026-08-28`.

## Authority

`author instruction > project owner CURRENT > current outline > project idea > source-pattern > generic craft memory`

Source-pattern không tự:

- mở capability;
- đổi timeline;
- đổi quan hệ;
- trở thành foreshadow;
- thành canon;
- buộc outline phải sử dụng.

## Taxonomy retrieval chính

Các family thường dùng:

- `tournament-competition`
- `secret-realm-expedition`
- `war-siege`
- `sacrifice-ritual`
- `internal-resource-conflict`
- `faction-institution`
- `economy-market`
- `pursuit-escort`
- `inheritance-trial`
- `mystery-investigation`
- `catastrophe-defense`
- `craft-profession`
- `relationship-peer`
- `travel-home-road`
- `progression-concealment`

Không coi taxonomy là schema cứng. Có thể thêm family khi corpus mới tạo nhu cầu retrieval mới.

## Nguyên tắc cuối

Pattern chỉ đáng mở sâu nếu giúp trả lời một bài toán cụ thể như:

- ai muốn gì;
- tài nguyên/quyền tiếp cận nào đang thiếu;
- ai sở hữu thông tin nào;
- địa lý/thời gian ép lựa chọn ra sao;
- quan hệ nào đổi;
- progression nào chịu tác động;
- residue nào còn sống sau cục.

Nếu pattern chỉ làm outline “giống truyện top hơn” nhưng không mọc từ source pressure của project, bỏ nó.
