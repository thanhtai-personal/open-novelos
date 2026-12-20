# Xianxia Craft Source Curation

## Mục đích

Reference này quản cách **chọn lọc tác phẩm tiên hiệp/tu chân nổi tiếng làm craft lens** cho NovelOS.

Nó không phải danh sách "truyện hay nhất", không phải corpus để mô phỏng văn phong, và không cho phép nhập cốt truyện, câu chữ, nhân vật, pháp bảo hoặc hệ cảnh giới của tác phẩm khác vào project.

Mục tiêu là chỉ giữ những **cơ chế sáng tác có thể chuyển giao** mà skill hiện tại còn thiếu.

## 1. Quy tắc chọn nguồn

Một tác phẩm chỉ đáng thêm vào craft library nếu qua đủ bốn gate:

1. `Distinct contribution`: có ít nhất 2 cơ chế kỹ thuật chưa được reference hiện tại bao phủ đủ sâu.
2. `Transferable`: cơ chế dùng được cho nhiều truyện, không phụ thuộc tên riêng/lore riêng.
3. `Non-imitative`: có thể mô tả thành rule mà không cần bắt chước giọng văn hoặc chuỗi tình tiết.
4. `Context-efficient`: giá trị đủ lớn để đáng tăng context; nếu chỉ trùng một skill đã có, ghi chú nhưng không tạo reference mới.

Không thêm tác phẩm chỉ vì nổi tiếng.

## 2. Quyền và cách dùng nguồn

Mặc định với tác phẩm thương mại bên ngoài:

- `rights_status = metadata_only` hoặc `internal_review_only`;
- chỉ lưu metadata, craft note và cơ chế trừu tượng;
- không lưu chương dài, đoạn trích dài, pattern câu đặc thù hoặc prompt "viết như tác giả X";
- khi cần kiểm một đặc điểm, ưu tiên trang chính thức/nhà phát hành/tác giả hoặc bản người dùng cung cấp hợp lệ;
- craft rule sau khi trừu tượng phải tự đứng được mà không cần độc giả biết tác phẩm nguồn.

## 3. Ma trận nguồn được chọn

### `Phàm Nhân Tu Tiên Truyện` — Vong Ngữ

**Lens giữ lại:**

- kinh tế tiến cấp và tính khan hiếm của tài nguyên;
- quyết định dựa trên rủi ro, thông tin, chuẩn bị và đường lui;
- tăng trưởng thể hiện bằng **mở rộng tập phương án**, không chỉ tăng uy lực;
- đời sống tầng thấp, giao dịch, đường đi, nghề phụ và giá vật chất làm nền cho lựa chọn.

**Nạp qua:** `cultivation-progression-economy.md`.

**Không nhập:** nhịp cốt truyện, vật phẩm, cơ duyên hoặc tính cách cụ thể của nhân vật nguồn.

### `Tiên Nghịch` — Nhĩ Căn

**Lens giữ lại ở mức phụ trợ:**

- khoảng lặng/phàm tục có thể dùng để hiệu chỉnh lại thước đo sau arc quyền năng lớn;
- lựa chọn lặp nhiều năm có thể đổi quan hệ của nhân vật với sinh tử, thời gian và người cũ;
- motif phải đổi nghĩa theo đời sống đã trải qua.

Các cơ chế này đã được `epochal-saga-payoff.md` và `xianxia-emotional-causality.md` bao phủ khá sâu, nên **không tạo reference riêng** để tránh trùng.

### `Diệt Vận Đồ Lục` — Ái Tiềm Thủy Đích Ô Tặc

**Lens giữ lại:**

- cảnh giới là thay đổi về cách hiểu/quyền vận dụng luật, không chỉ thêm thanh năng lượng;
- đột phá cần có `conceptual prerequisite`;
- thiên kiếp/thử thách nên chạm đúng điểm yếu của con đường tu;
- công pháp là một mô hình về thế giới, do đó có counter, giới hạn và hệ quả tri thức.

**Nạp qua:** `cultivation-epistemology-and-breakthrough.md`.

### `Đại Đạo Tranh Phong` — Ngộ Đạo Giả

**Lens giữ lại:**

- tông môn là **thiết chế tri thức và quyền truy cập**, không chỉ phe chiến đấu;
- đạo thống cạnh tranh qua truyền thừa, danh phận, quyền giảng, tài nguyên và quyền diễn giải;
- người mạnh vẫn bị ràng buộc bởi cấu trúc lợi ích và quy tắc thừa nhận.

Các điểm này được ghép với lens `Diệt Vận Đồ Lục` thay vì tạo file riêng.

### `Tu Chân Liêu Thiên Quần` — Thánh Kỵ Sĩ Đích Truyền Thuyết

**Lens giữ lại:**

- ensemble có ký ức xã hội; người khác nhớ việc đã xảy ra và mang nó sang tương tác mới;
- character voice được xây bằng nhịp phản ứng, thói quen, tri thức và cách đùa khác nhau;
- running gag phải biến đổi theo status/quan hệ, không lặp nguyên xi;
- một mạng nhân vật có thể tự tạo plot bằng lời nhắn, tin đồn, ân tình, hiểu nhầm và trợ giúp chéo.

**Nạp qua:** `ensemble-social-memory.md`.

### `Nhất Niệm Vĩnh Hằng` — Nhĩ Căn

**Lens giữ lại:**

- một trait mạnh có thể là **plot engine** nếu mỗi lần xuất hiện buộc nhân vật chọn khác chứ không chỉ thành câu cửa miệng;
- hài có thể giảm áp lực tạm thời nhưng không được xóa hậu quả thật;
- comedy và danger có thể cùng tồn tại khi nhân vật vẫn phải trả giá cho quyết định.

Các điểm này được ghép với `ensemble-social-memory.md`.

### `Xích Tâm Tuần Thiên` — Tình Hà Dĩ Thậm

**Lens giữ lại:**

- tuyến dài có thể giữ nhân vật phụ sống qua hàng nghìn chương bằng agenda riêng và callback có biến đổi;
- quốc gia/tông môn/gia tộc/đạo thống cần lợi ích, pháp lý, danh dự và lịch sử riêng;
- một quyết định địa phương có thể tạo hậu quả ngoại giao/xã hội ở xa;
- public narrative và uy tín là tài nguyên thật.

**Nạp qua:** `institutional-power-and-moral-conflict.md`.

### `Kiếm Lai` — Phong Hỏa Hí Chư Hầu

**Lens giữ lại:**

- triết lý chỉ có lực khi gắn với việc ai phải làm gì, mất gì, nợ ai;
- đối thoại đạo lý nên là xung đột giữa hai mô hình sống có hậu quả, không phải hai loa phát châm ngôn;
- địa danh, nghề, lễ tục và quan hệ địa phương có thể tạo "đạo lý sống" từ dưới lên.

**Nạp qua:** `institutional-power-and-moral-conflict.md`.

**Không nhập:** nhịp câu, lối ví von, aphorism hoặc giọng văn nhận diện của tác phẩm.

### `Đại Đạo Triều Thiên` — Miêu Nị

**Lens giữ lại:**

- nhân vật rất giỏi không nhất thiết phải được giải thích ngay từ POV nội tâm;
- có thể tạo `competence mystery`: người khác dựng mô hình về họ, rồi sự kiện xác nhận/sửa mô hình đó;
- bí mật thân phận cần để lại dấu hành vi, giới hạn và hậu quả trước reveal.

**Nạp qua:** `competence-mystery-and-perspective.md`.

## 4. Các nguồn chưa cần tách thêm

`Ngã Dục Phong Thiên`, `Cầu Ma`, `Tiên Nghịch` và nhiều trường thiên cùng dòng có giá trị lớn ở motif, payoff, quy mô, đạo niệm và identity, nhưng phần đáng chuyển giao hiện đã nằm nhiều trong:

- `epochal-saga-payoff.md`;
- `xianxia-emotional-causality.md`;
- `psychological-depth.md`;
- `web-serial-craft.md`.

Chỉ tạo reference riêng khi có nhu cầu mới rõ ràng, không tạo vì muốn "đủ bộ".

## 5. Rule chống học sai

Không được rút từ một tác phẩm:

- "main phải cẩn thận";
- "main phải khổ";
- "phải có đấu giá";
- "phải có tông môn tranh quyền";
- "phải có hài";
- "phải có đại đạo triết lý";
- "phải có nhân vật bí ẩn";
- "phải có thiên kiếp nhiều tầng".

Đó là **bề mặt**.

Chỉ rút rule dạng:

- tài nguyên phải có nguồn gốc hợp lý và có thứ phải đổi lấy;
- đột phá phải đổi quyền hành động;
- quan hệ nhóm phải có memory;
- thiết chế phải có interest vector;
- tranh luận phải ép lựa chọn;
- bí ẩn phải có dấu vết tự nhiên để người đọc có thể lần theo, không cần mô phỏng chuỗi chứng cứ kiểu điều tra.

## 6. Source audit 2026-08-29 — web serial và tiên hiệp

Batch này được dùng để bổ sung `web-serial-craft.md`, không tạo một skill song
song vì phần lớn craft đã có trong NovelOS.

### MCPMarket `chinese-novelist` và bundle đã cài

**Giữ lại:** phân tách planning/draft/revision; mở đầu phải sớm có lực đang hoạt
động; dialogue có mục đích, giọng và subtext; kết chương cần nối nhân quả; lượt
polish ưu tiên chi tiết cụ thể, action beat, giảm tính từ và cảm xúc trừu tượng.

**Không nhập:** workflow năm câu hỏi; layout filesystem riêng; giới hạn 10–50
chương; quota 3.000–5.000 chữ, 3–5 cảnh; “xung đột trong 20% đầu”; cliffhanger
bắt buộc; kéo dài nội dung để đạt số chữ; “xóa chất AI” như một lớp mỹ phẩm.

Lý do: đây là skill viết truyện phổ thông có một số checklist hữu ích, nhưng
các quota của nó xung đột với nguyên tắc `nhân quả sống, không quota kỹ thuật`
và source-first workflow của NovelOS.

### OpenClaw `Novel Outline`

**Giữ lại:** framework là giàn giáo có thể bẻ; chapter summary một câu dùng để
phát hiện chương đứng yên hoặc quá tải; tuyến phụ nên soi chiếu/đối trọng theme
và hội tụ trước cao trào nếu nhân quả yêu cầu.

**Không nhập:** mốc 25/50/75 như luật; một cấu trúc ba hồi mặc định cho mọi
trường thiên.

### Scribble Hub forum — “Three Feelings Rule”

Nguồn cộng đồng, chỉ dùng như hypothesis về reception.

**Giữ lại sau khi trừu tượng:** progression cần trở ngại, giá và cảm giác đổi
khả năng; cảnh giới phải có bản sắc; đối thủ thông minh giữ lực cho thắng lợi;
tu luyện có thể bị khóa bởi `people + understanding + resources + environment`.

**Loại bỏ hoàn toàn:** “cứu mỹ nhân” như công thức bắt buộc; giả định giới tính
và thị hiếu; harem/sexual reward; khẳng định một kiểu protagonist là phổ quát;
phán quyết thể loại dựa trên thành kiến. Quan hệ trong NovelOS phải giữ agency
hai phía và đi qua lịch sử tương tác.

### NovelUpdates `Xian Xian`

Đây là trang metadata/review cho một tác phẩm cụ thể, không phải cẩm nang craft.
Chỉ dùng review như tín hiệu reception yếu: một đơn vị vụ việc có thể đồng thời
đẩy hành động, bí ẩn dài và quan hệ; nhân vật phụ có self-interest giúp thế giới
không xoay quanh main.

Không nhập tình tiết, nhân vật, thế giới, hình ảnh hoặc giọng văn của tác phẩm.

### ChinaFetching `Xianxia` overview

Dùng như secondary orientation, không dùng làm lịch sử/tôn giáo có thẩm quyền.
Giữ nhắc nhở rằng tiên hiệp không chỉ là thang sức mạnh: tu luyện còn chạm
chuyển hóa bản thân, cách hiểu đạo, không gian/ritual/material culture và trật
tự xã hội. Project canon quyết định biểu hiện cụ thể; không áp một giáo lý hoặc
lộ trình tu luyện “chuẩn” lên mọi truyện.

### WebNovel answer và Baidu `Xianxian`

WebNovel answer quá tổng quát, không tạo craft rule mới. Trang Baidu là hồ sơ
nhân vật của một tác phẩm thương mại, không phải nguồn về thể loại; các pattern
trừu tượng có thể suy ra từ đó đã được `kim thủ chỉ tạo vấn đề mới` và `liên
minh có lợi ích/lời hứa/lòng tin` bao phủ. Không nhập dữ liệu tác phẩm.

### Provenance

- https://mcpmarket.com/tools/skills/chinese-novelist
- local installed bundle: `~/.agents/plugins/mcpmarket-me/skills/chinese-novelist/`
- https://openclawlaunch.com/skills/novel-outline
- https://www.scribblehubforum.com/threads/the-perfect-formula-for-xianxia-novels.5141/
- https://www.novelupdates.com/series/xian-xian/
- https://www.chinafetching.com/xianxia
- https://www.webnovel.com/ask/q334464877157401
- https://baike.baidu.com/en/item/Xianxian/3489045

## 7. Checklist trước khi thêm nguồn mới

- Tác phẩm này cho skill mới nào mà repo chưa có?
- Có thể mô tả skill mà không nhắc cốt truyện nguồn không?
- Có đang vô thức học trope bề mặt thay vì cơ chế?
- Reference mới có thật sự cần tách file không?
- Có nguy cơ làm planning thành template đồng phục không?
- Có guard để project canon thắng không?

Nếu ba câu đầu không có câu trả lời rõ, không thêm.
