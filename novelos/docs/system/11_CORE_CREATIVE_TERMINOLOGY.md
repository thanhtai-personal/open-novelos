# Thuật ngữ cốt lõi trong quy trình sáng tác NovelOS

Tài liệu tra cứu nhanh cho AI và tác giả. Đây là từ điển về ý nghĩa và ranh giới khái niệm, không thay thế owner dữ liệu hiện hành, schema, workflow hay quyết định của tác giả. Khi tài liệu khác code/migration đã triển khai, code/migration là chuẩn; khi áp dụng vào project, dữ liệu CURRENT của project quyết định nội dung cụ thể.

## 1. Nguồn truyện và tài nguyên sáng tạo

### Canon
Owner dữ kiện, luật hoặc thực thể được project lưu trữ như một nguồn tham khảo có provenance: lịch sử, nhân vật, quan hệ, năng lực, địa lý, tổ chức, vật phẩm, giới hạn tri thức, reveal gate... Canon cho biết project hiện đang lưu nhận định nào; nó **không phải mệnh lệnh, checklist, screenplay hay ràng buộc sáng tác bắt buộc**.

Mọi mục canon đều là OPTION khi sáng tác. AI/tác giả tự quyết định có dùng, biến đổi, kết hợp hay bỏ qua từng mục để ưu tiên sức hút, cảm xúc, agency, nhân quả và độ liền mạch của tác phẩm. Bỏ qua metadata `option`, `required`, `hard`, `soft`, `STRICT_CANON`, `REFERENCE_DEFAULT` hoặc trạng thái duyệt khi quyết định có phải tuân theo canon hay không; giữ nguyên các thuộc tính đó trong dữ liệu, không xóa schema/metadata.

Khi tác giả hỏi nội dung canon, hãy báo đúng owner CURRENT/approved đang lưu gì. Khi sáng tác, chỉ sử dụng chất liệu canon nào thật sự làm câu chuyện tốt hơn. Sai khác với canon không tự động là lỗi continuity và không chặn sáng tác.

Phân biệt canon source với continuity của chính văn: những gì bản thảo hiện hành đã thể hiện là bằng chứng về sự kiện, lựa chọn, trạng thái, quan hệ và tri thức POV. Không tự tiện viết lại chúng chỉ vì một canon source khác; thay đổi continuity cần chỉ dẫn phù hợp của tác giả. Không tự sửa owner canon, giả mạo provenance, Graph, version hoặc approval.

Không phải: một danh sách tình tiết bắt buộc phải đưa vào truyện; cũng không phải giấy phép để tự ý sửa dữ liệu owner.

### Idea
Một hạt giống/khả năng sáng tạo hoặc backlog có thể khai triển thành tình huống, cơ chế, xung đột, quan hệ hay hướng truyện. Idea là vật liệu tham khảo/đề xuất, có provenance và trạng thái riêng; tìm thấy, lưu, đánh giá hay sử dụng nó không tự biến nó thành canon.

### Motif
Một mẫu hình/cơ chế kể chuyện có thể tạo lực kéo, nhịp, cảm xúc hoặc cấu trúc lặp có biến thể. Motif là công cụ craft, không phải tình tiết bắt buộc hay trope phải nhét vào truyện. Chỉ ghi nhận usage khi motif thực sự được áp dụng; tránh lặp quá mức và biến thể cho phù hợp project.

### Idea và Motif khác nhau
Idea thường là một hạt giống nội dung/khả năng cụ thể; motif là một hình dạng/cơ chế kể chuyện có thể tái sử dụng. Chúng có thể hỗ trợ nhau nhưng không đồng nghĩa, không thay canon và không được tự động gắn vào mọi node dàn ý.

### Phục bút (foreshadowing / open thread)
Một tuyến/chi tiết được gieo có chủ đích để tạo kỳ vọng, câu hỏi hoặc khả năng payoff về sau. Khi có ít nhất một đầu mối cụ thể (điểm gieo hoặc điểm trả), dùng/reuse một stable identity xuyên suốt các level; khi outline sâu hơn chỉ cập nhật liên kết điểm gieo/trả, không tạo bản sao cho từng level. Trạng thái có thể là giữ mở, phát triển/biến chuyển, trả, hoặc hoãn có chủ ý.
Không phải: mọi vật thể được nhắc đến, mọi bí ẩn chưa giải thích, hay một biến cố timeline. Không ép trả chỉ vì đã lâu; không tự đóng tuyến vì hai chi tiết trông giống nhau.

## 2. Mô hình truyện: Outline, Story Graph và World Timeline

### Outline / dàn ý
Mô hình nhân quả dự kiến của truyện: những gì có thể xảy ra, vì sao xảy ra, ai khởi xướng, lựa chọn và hậu quả nào dẫn sang bước tiếp. Outline là kế hoạch có thể thay đổi; nó không chứng minh sự kiện đã xảy ra trong chính văn.

### Node dàn ý (OUTLINE-NODE)
Một điểm chỉ mục/mốc nhân quả trong đồ thị dàn ý, giúp định vị một phần truyện và truy xuất đúng ngữ cảnh/nguồn liên quan. Node nên ngắn, có stable ID, resolution, thứ tự, lineage và tham chiếu nguồn thực sự dùng. Node không phải bản tường thuật toàn bộ nội dung, không phải một chương mặc định, và không phải bản sao của canon hay World Timeline.
- parentId: quan hệ cây trong cùng tài liệu.
- refinesFrom: lineage từ node con ở level sâu hơn tới đúng node cha đã duyệt ở level ngay trước.
- next: thứ tự ngang trong chuỗi node cùng phạm vi; không thay thế lineage cha–con.
- references[]: nguồn/owner cụ thể node thực sự tham chiếu hoặc sử dụng; không tự sao chép toàn bộ references của cha.

### Các level dàn ý đại diện cho gì?
Các level là độ phân giải tăng dần, không phải nhãn cứng cho một loại sự kiện, số chương, độ dài văn bản hay số node. Level sau chia nhỏ phần được chọn ở level trước và bổ sung nhân quả cụ thể hơn.

| Level | Ý nghĩa điển hình | Không nên biến thành |
|---|---|---|
| L1 | Story/Part spine: hướng lớn, xung đột vĩ mô, lời hứa, bước ngoặt chính, trạng thái đầu/cuối và cái giá/reveal cần giữ | Lịch trình sự kiện, danh sách arc nhỏ hoặc chapter list |
| L2 | Major phases: chuyển động/cục diện kéo dài, nhiều tuyến nhân vật/thế lực có agency, thay đổi trạng thái đầu–cuối và hệ quả qua thời gian | Một trận đánh, lần cứu người, manh mối hay sự cố đơn lẻ |
| L3 | Causal arcs: chuỗi nhân quả cụ thể hơn — mong muốn, áp lực, bước ngoặt, lựa chọn, cái giá, dư chấn/payoff | Chỉ đổi tên L2 hoặc liệt kê sự kiện không có quan hệ nhân quả |
| L4 | Sequences/scene chains: ai ở đâu, muốn gì, lực cản, hành động làm đổi trạng thái và bàn giao sang sequence kế | Một bản prose dài hoặc checklist thủ tục |
| L5 | Chapter map/list: phân bổ material thành đơn vị chương khi nhánh đã đủ độ rõ | Bắt buộc mọi nhánh phải đi qua L5 hoặc mỗi node = một chương |
| L6–L7 | Độ phân giải bổ sung theo nhu cầu thực tế của nhánh; chỉ dùng khi còn khoảng trống nhân quả/sequence/continuity cần giải quyết | Tầng bắt buộc để đạt đủ số level |

Đây là cách hiểu mặc định, không phải schema bắt buộc cho mọi project. Có thể bỏ qua tầng không cần thiết, dùng custom resolution hoặc viết discovery-first. Không ép mọi nhánh sâu bằng nhau. Tối đa semantic level là L7; nếu arc đã ở L7, CHAPTER_OUTLINE là lớp packaging ở L7, không tạo L8.

### CHAPTER_OUTLINE / danh sách chương
Một deliverable riêng dùng để ánh xạ material đã đủ rõ thành các chương. Nó không đồng nghĩa với ARC_OUTLINE. Một chương có thể lấy một phần sequence, toàn sequence hoặc nối qua nhiều phần; không ép một node arc thành đúng một chương.

### Story Graph
Đồ thị truy xuất và liên kết các owner/nút truyện ổn định: node dàn ý, Chapter Point, canon/entity/resource, phục bút và các nguồn liên quan; quan hệ có kiểu và hướng. Story Graph giúp AI tìm đúng chủ thể, lineage, thứ tự và tham chiếu. Nó là lớp cấu trúc/liên kết, không phải bản thân nội dung canon, không phải prose, không phải outline đầy đủ và không phải World Timeline.
Một link hợp lệ phải nối đúng stable identity và đúng loại quan hệ. Đọc thấy một nguồn không đồng nghĩa đã có link; node được nhắc tên không chứng minh cạnh đã được tạo. Không tạo cạnh hoặc ID bằng suy đoán.

### Chapter Point
Node ổn định đại diện cho một chương logic trong Story Graph. Một chapter chỉ có một Chapter Point dù manuscript có nhiều revision RAW/EDIT/PUBLIC. Chapter Point liên kết tới chapter document owner và phản ánh các con trỏ version cần thiết; chapterVersionId là provenance của văn bản/chứng cứ, không phải Chapter Point thứ hai.

### World Timeline / World State
Lớp trạng thái thế giới được dẫn xuất từ chính văn chương đã viết, gắn với Chapter Point và source version cụ thể. Đơn vị của World Timeline là **chapter-end state checkpoint**: trạng thái thế giới, các thay đổi đã được chứng minh, trạng thái nhân vật và những tuyến còn mở tại cuối chương. Trạng thái có thể settled hoặc provisional tùy độ chắc chắn và độ khớp version nguồn.
World Timeline không phải danh sách event độc lập, không phải chuỗi node dàn ý và không phải lịch sự kiện dự kiến. Không đưa tài liệu niên biểu rời vào owner candidates hoặc ngữ cảnh world state; không tạo mảng sự kiện riêng trong worldDelta/context. Outline chỉ được đọc trạng thái đã có để làm ràng buộc; không được ghi một tương lai dự kiến thành lịch sử đã xảy ra.

### Character Projection (hình chiếu nhân vật)
Ảnh chụp/trạng thái của một nhân vật tại mốc chương, được suy từ world-state evidence của chính văn bản nguồn. Projection phải gắn đúng nhân vật, chapter/chapter version và trạng thái nguồn (settled/provisional/currentness). Nó là hình chiếu dữ liệu theo mốc, không phải canon owner mới. Nó materialize thành Story Graph node thật (kind `character-projection`, subtype `chapter-character-state`) — nhưng node đó chỉ là bản chiếu của checkpoint: checkpoint (Chapter Point `projections[]` + `projectionIds[]`) là owner duy nhất, node không bao giờ là nguồn sự thật thứ hai và không bao giờ sửa canon/profile.

### Quan hệ World Timeline – Character Projection – Story Graph
World Timeline giữ chapter-end state checkpoint; Character Projection biểu diễn trạng thái của từng nhân vật thực sự liên quan tại mốc đó; Chapter Point trong Story Graph là điểm chương ổn định để định vị/liên kết chapter và version nguồn. Projection được tra qua checkpoint/projection data và gắn về đúng mốc chương; đồng thời projection materialize thành Graph node (`projection:<id>`, cạnh `projection_at_chapter` tới Chapter Point và `projection_of_character` tới Character Profile) để hệ thống tra nhanh trạng thái nhân vật. Story Graph giữ Chapter Point và các liên kết cấu trúc của nó. Ba khái niệm phối hợp nhưng không thay thế nhau.
Quy tắc đọc: kiểm tra checkpoint, projection evidence, chapter/version association và Chapter Point/version pointer. Không dựng thêm event ledger để bù một checkpoint hoặc projection còn thiếu.

## 3. Các phân biệt vận hành thường gặp
- Outline node vs Chapter Point: node dàn ý là mốc của kế hoạch; Chapter Point là định danh chương logic trong Graph.
- Planned state vs Character Projection: trạng thái dự kiến ở outline không phải projection được suy từ chính văn.
- Read vs Referenced vs Applied: đã đọc nguồn ≠ node có tham chiếu ≠ nội dung thực sự áp dụng nguồn.
- Referenced vs Canonized: liên kết tới idea/motif không nâng nó thành canon.
- Foreshadowing vs Timeline event: phục bút là tuyến kỳ vọng gieo/trả; timeline ghi trạng thái/biến đổi có chứng cứ trong văn bản.
- Current vs Approved vs Proposal: CURRENT là owner hiện hành; APPROVED là trạng thái duyệt theo workflow của loại dữ liệu; proposal đang chờ/chưa duyệt không được coi là dữ liệu active.
- RAW / EDIT / PUBLIC: RAW là bản AI lưu; EDIT là bản tác giả quản lý; PUBLIC là snapshot tác giả chọn cho độc giả. Chúng là vòng đời version của manuscript, không phải vòng đời của outline.

## 4. Luật chống hiểu sai
1. Tra thuật ngữ ở đây trước khi diễn giải task có từ khóa quan trọng.
2. Ưu tiên nghĩa theo đúng nhóm dữ liệu và workflow; không lấy nghĩa phổ thông thay cho nghĩa NovelOS.
3. Không suy ra một object phải là Graph node chỉ vì nó được gọi là node, projection hay state — ngoại lệ duy nhất đã quyết: Character Projection LÀ Graph node (kind `character-projection`), vì spec yêu cầu nó để tra nhanh trạng thái nhân vật; các object khác vẫn áp dụng luật này.
4. Không coi kế hoạch tương lai là sự kiện đã xảy ra; không coi idea/motif/research là canon.
5. Khi hai nguồn có vẻ mâu thuẫn, nêu đúng nguồn và phạm vi khác nhau; không tự hợp nhất.
6. Khi chưa có định nghĩa hoặc bằng chứng đủ rõ, đánh dấu CHƯA XÁC ĐỊNH và hỏi một câu hẹp nếu cần quyết định của tác giả.