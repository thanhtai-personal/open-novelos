# Tạo Danh Sách Chương

Dùng reference này khi người dùng yêu cầu tạo danh sách chương, lập danh sách chương, chia chương, chapter list, chapter cards, hoặc tách dàn ý đã duyệt thành các chương đánh số.

## Thứ tự nạp nguồn bắt buộc

1. Đọc project rules/adapter hiện hành.
2. Đọc `skills/novel-writing/SKILL.md`.
3. Đọc file này.
4. Đọc `@novelos/skills/outline-engineering/references/attractiveness-standard.md` và `references/development-editing-lessons.md`.
5. Đọc `references/planning.md`, `references/scene-and-structure.md`, `references/xianxia-domain-system.md`, `references/intrigue-hidden-hands.md` và `references/translated-novel-craft.md`. Nếu phạm vi có quan hệ kéo dài, mất mát, hy sinh, hội ngộ, trở về chốn cũ hoặc vật lặp nhiều arc, đọc thêm `references/xianxia-emotional-causality.md`. Nếu có ensemble nhiều cạnh quan hệ, đọc `references/relationship-dynamics.md`; nếu arc phụ thuộc địa vực / hành trình / bí cảnh, đọc `references/xianxia-scene-description.md`; nếu có chiến trận quan trọng, đọc `references/xianxia-combat-choreography.md`. Nếu là trường thiên huyền huyễn/progression có long-clock, nghề phụ/cơ duyên, tournament, return arc hoặc đổi arena, đọc thêm `@novelos/skills/outline-engineering/references/tiancan-tudou-fourworks-serial-architecture.md` và `references/tiancan-tudou-fourworks-scene-craft.md`. Nếu phạm vi có cổ sử nhiều lớp, di tích/cấm địa/cổ chiến trường, mystery xuyên nhiều arc, world-mutation, vật/nơi lặp đổi nghĩa, shared-universe/legacy hoặc endgame hội tụ kỷ nguyên, đọc thêm `@novelos/skills/outline-engineering/references/chendong-trilogy-deep-time-mystery-architecture.md` và `references/chendong-trilogy-mythic-archaeology-scene-craft.md`.
6. Đọc CURRENT outline/timeline owner của project.
7. Đọc các source owner liên quan: nhân vật, tu luyện, thế lực, địa lý, cái chết/luân hồi và phong cách nếu phạm vi chương chạm tới chúng.

Không tạo danh sách chương từ trí nhớ hoặc chỉ dựa trên ngữ cảnh chat.

### Gate đồng bộ với Studio

Sau khi chapterize / sửa chapter card CURRENT:

1. chạy Resync / `sync --force` để `story-map.chapterCards` phản ánh source mới;
2. `Danh sách chương → Nạp từ source` phải cho đúng số card CURRENT;
3. Ready tạo từ `sourceFingerprint` cũ là **stale**, chỉ để lịch sử và không được kích hoạt;
4. nếu source CURRENT có `0 chapter card`, phải nói rõ **chưa chapterize**; Resync không được giả vờ rằng structural outline đã là chapter registry.

## Nơi ghi kết quả

Ghi danh sách chương vào đúng chapter-list owner mà project contract quy định. Không hard-code đường dẫn của một project vào global skill và không trộn chapter list vào outline owner nếu cấu trúc project tách hai lớp.

## Cấu trúc đầu ra

Mỗi mục chương nên có:

- số chương và tiêu đề tiếng Việt có dấu;
- POV / giới hạn biết;
- sự kiện chính;
- chuyển động phụ hoặc nhịp quan hệ;
- xung đột, hắc thủ, sau màn hoặc áp lực nếu có;
- cái giá, hậu quả, manh mối hoặc món nợ được tạo ra;
- dư âm cảm xúc / vật-nơi mang sang chương sau nếu có và có tác dụng thật;
- file canon ràng buộc chương;
- lỗi cần tránh;
- móc nối sang chương sau.
- nếu chương phụ thuộc địa hình: route anchor / environmental pressure đủ để prose không tự bịa map;
- nếu có trận đánh quan trọng: mục tiêu, điều kiện thắng/rút, state reversal chính, thương tích/tài nguyên mang sang và hậu quả lộ bí mật;
- nếu chương làm đổi mạng quan hệ: cạnh nào đổi, ai biết thêm gì, người thứ ba nào chịu cascade; không cần ghi nếu chỉ là tương tác nhẹ.

Với cụm chương gọn, có thể dùng bảng Markdown. Với các chương mở đầu dày đặc, ưu tiên mỗi chương một tiểu mục ngắn để động cơ, xung đột và payoff dễ đọc.

## Cổng chất lượng

> **Ưu tiên tối cao khi chia chương:** chapter list phải phục vụ diễn biến tự nhiên, không được biến dàn ý thành một chuỗi checkpoint. Nếu số chương, vị trí payoff, cửa cảnh giới hoặc một motif đã dự kiến khiến nhân vật phải hành động gượng, phải sửa mapping chứ không bẻ nhân vật.

- Trước khi khóa danh sách, audit theo `attractiveness-standard.md` ở đúng tầng chapter list. Điểm outline/phase không được truyền xuống; prose chưa có phải ghi `NOT_SCORED`. Sửa card trùng beat và chuyển động nhân quả trước khi sửa title.
- **Movement contract:** cột diễn biến phải kể một việc trong truyện, không kể yêu cầu dành cho người viết. Ở mức tối thiểu, người đọc cần nhận ra actor, hành động/biến cố, kết quả làm trạng thái đổi và carryover nếu có; lực cản chỉ ghi khi thật sự tác động. Câu như `phải tạo nguyên nhân`, `phải thực hiện lựa chọn`, `đã đổi và trở thành cầu sang` hoặc `loại bỏ một đường lui` không hợp lệ nếu không gọi tên biến cố, hành động và thứ bị mất.
- **Strip-title gate:** trước khi tin chỉ số movement unique, che tiêu đề chương hiện tại và kế tiếp trong mọi mô tả rồi audit lại. Nếu phần còn lại trùng, chỉ paraphrase, hoặc chủ yếu là câu khung biên tập, card phải nhập/sửa. Title khác nhau không tạo state change.

- Không chia chương theo quota `mỗi chương một hook`, `mỗi cục một mystery`, `đến chương N phải combat / romance / hài / seed`. Nhịp căng–thả phải sinh từ sự việc đang diễn ra.
- **Continuity gate:** mỗi chapter card là một trường diễn biến liên tục; không dùng `N ngày/tháng/năm sau`, hard cut hoặc ranh chương để nhảy qua quãng sống tạo capability, quan hệ, dưỡng thương, hành trình hay biến đổi tâm lý. Timeline meta có thể ghi một quãng dài, nhưng khi bung chapter list phải cho thấy đường chuyển bằng cảnh.
- **Không task hóa chapter list.** Nếu nhiều cụm liền nhau đọc thành `học → thi → nhận việc → làm → nhận thưởng` hoặc `vào map → xử việc → ra → vào lại`, phải lùi lên sửa đại arc trước khi tiếp tục chia chương. Thủ tục, quyền hạn và nghề nghiệp là nền vận hành; chỉ đưa lên thành trọng tâm khi có người thật sự chịu lực từ chúng.
- **Không để mục tiêu duy trì gánh cốt truyện một mình.** Các nhu cầu `giữ suất / trả phí / xin quyền / tìm người bảo chứng / đủ chuẩn / chờ xét` chỉ là nền. Khi một nhu cầu như vậy kéo quá một chuyển động, chapter cards phải chỉ rõ `đồng hồ hữu hình + người/phe đang đẩy cục + mất mát vượt khỏi thủ tục + phản công do nhân vật khởi xướng`. Nếu hai card liền nhau vẫn chỉ khác công đoạn, gộp hoặc dựng lại; đổi title không tạo ra biến chuyển.
- **Không tự gán flaw / trauma / bài học nhân vật từ một biến cố.** Chapter card chỉ được ghi diễn giải tâm lý cao tầng khi owner canon hoặc tác giả đã chốt. Nếu source chỉ xác nhận hành vi, ghi hành vi và hậu quả; không tự thêm nhãn đạo đức.
- **Audit motif môi trường theo cụm.** Một motif lặp ở nhiều arc không liên quan chỉ vì tiện tay phải được xem là lỗi thiết kế. Không thay một motif bị lạm dụng bằng một motif khác hàng loạt; mỗi địa vực phải có chất liệu riêng.
- **Kiểm mỏi do tái nhập map.** Có lý do logic để ra/vào chưa đủ. Nếu cùng một địa vực xuất hiện dồn dập với cùng nhịp, cân nhắc giãn bằng arc khác hoặc nhập thành một chuyến dài đi sâu hơn.
- Không bắt một chi tiết đã xuất hiện phải quay lại chỉ để chứng minh đó là phục bút. Chapter list được phép giữ các ký ức, trò vui, thất bại và nhân vật đi ngang có giá trị ở chính thời điểm chúng xảy ra.
- Một chương hoặc cụm chương đời thường hợp lệ khi nó làm quan hệ, nghề nghiệp, địa điểm hay thói quen trở nên sống động; không cần gắn thêm âm mưu để “hợp thức hóa”.
- **Audit nhân quả cảm xúc theo tuyến, không theo quota.** Đọc riêng từng quan hệ quan trọng qua nhiều chương: `Bond -> Test -> Choice -> Cost -> Residue -> Return`. Không yêu cầu đủ sáu bước trong mọi arc, nhưng payoff lớn phải có lịch sử hành động và hậu quả mang sang.
- **Audit mạng quan hệ, không dùng thanh thiện cảm.** Với cast lớn, theo dõi ít nhất các cạnh quan trọng theo `public/private state`, trust, debt, knowledge asymmetry, duty và residue. Một hành động lớn với A phải được kiểm xem B/C có đổi thái độ, nghĩa vụ hoặc cách định danh hay không. Không bắt mọi cạnh phải đổi ở mọi chương.
- **Giữ off-protagonist edges.** Nhân vật phụ quan trọng phải có đời và quan hệ ngoài main khi canon cho phép. Nếu cả bảng chương cho thấy mọi mối quan hệ chỉ được kích hoạt khi nhân vật chính xuất hiện, cần sửa ensemble trước khi tăng romance/drama.
- **Địa vực phải có scene signature.** Trước một chặng dài ở map mới, khóa vật liệu, route logic, cảm giác chủ đạo và nguy cơ bình thường ở mức đủ dùng; không để prose về sau tự rơi vào `sương + gió + mưa + rừng/hang` giống nhau.
- **Combat card phải có state change.** Với trận quan trọng, chapter card phải biết mục tiêu, map, điều kiện thắng/rút, ít nhất một reversal có ý nghĩa và aftermath. Không chia nhiều chương chỉ vì cần nhiều chiêu; độ dài trận đi theo số lần trạng thái đổi và lựa chọn có giá.
- **Hy sinh / quyết định cực đoan phải có `choice ancestry`.** Chapter list phải gieo trước kiến thức, công cụ, giá trị hoặc lựa chọn nhỏ hơn khiến payoff cuối khả thi và đúng người; không sinh tuyệt kỹ/lời thề đúng lúc cần cứu cục.
- **Mất mát lớn không được biến mất sau một cụm chương.** Residue phải còn trong hành vi, mục tiêu, quan hệ, vật, nơi chốn hoặc vị thế xã hội; không cần nhắc bằng lời ở mọi chương.
- **Return/reunion phải có sai khác.** Khi nhân vật quay lại người, nơi hoặc vật cũ, chapter card phải nêu trạng thái đã đổi hoặc hành động chứng minh trạng thái mới; không dùng cảnh chỉ để recap quá khứ.
- **Vật lặp nhiều arc phải có tiểu sử.** Ít nhất một số lớp `công dụng / nguồn gốc / nghĩa xã hội / nghĩa quan hệ / cái giá` phải thay đổi hoặc được mở dần; không dùng pháp bảo như thẻ chỉ số chỉ để tăng chiến lực.
- Cảnh bếp núc, bữa ăn, thú nuôi, việc nhà hoặc trò vui nhỏ được giữ như **vốn cảm xúc** khi chúng làm rõ cảm giác thuộc về, thói quen hoặc quan hệ. Không cài điềm xấu vào mọi cảnh đời thường chỉ để chứng minh nó “có ích”.
- Khi một sự kiện tự nhiên cần nhiều / ít chương hơn dự kiến, thay đổi số chương. **Không có quỹ chương bất khả xâm phạm.**
- **Không chia chương theo quota dung lượng.** Nếu một chapter card vẫn là một đơn vị diễn biến logic nhưng prose về sau dài, giữ nguyên số chương; tầng drafting sẽ chia thành nhiều file prose cùng số chương / cùng tiêu đề và thêm index `01`, `02`...
- **Mỗi file prose phải có 1.500–1.700 từ, nhưng một chương không giới hạn tổng số từ.** Số file không được dùng làm lý do đổi số chương.

- Danh sách chương Phần 1 phải bám **zero-rebuild hiện hành** và các file canon chủ quản liên quan. Không sinh chapter list mới từ V1/V2 hoặc registry lịch sử.
- Không chuyển máy móc một hồi trong timeline tổng thành một cụm chương ngắn. Không dùng report / task lịch sử hoặc V1 để lấp số chương, nhịp cũ hoặc biến cố cũ.
- Nhịp chương mô phỏng kỹ thuật triển khai của `Phàm Nhân Tu Tiên Truyện`: chương phải có đường đi, tài nguyên, luật sống, nguy hiểm, cơ duyên, giá phải trả hoặc biến chuyển xã hội cụ thể. Không sao chép tình tiết, pháp bảo, nhân vật hoặc câu chữ của tác phẩm tham chiếu.
- Trước khi sinh một cụm cục / chương mới, phải tìm / đối chiếu 1–3 motif hoặc bố cục chức năng từ truyện tiên hiệp đã có trên mạng hoặc nguồn tham chiếu đã lưu. Copy motif ở tầng cấu trúc: loại cục, nhịp cài–trả, cơ duyên, hiểm địa, cái giá, phe hưởng lợi và hậu quả. Không bắt AI tự sáng tạo từ trắng nếu có motif thể loại phù hợp; nhưng phải đổi chất liệu, nhân vật, pháp bảo, pháp môn, địa danh, kết luận và payoff để không thành bản nhái.
- Từ Luyện Hư trở đi không được gom cảnh giới quá nhanh. Nếu timeline tổng chỉ ghi một hồi, khi chia chương vẫn phải mở thành đại arc có cục diện, quan hệ xã hội, đối thủ / cơ duyên và cái giá riêng.
- Không dùng lại bất kỳ timeline / chapter list cũ nào để lấy số. V2 bắt đầu từ trạng thái **không có chapter card hiệu lực**; chapterization mới được phép tạo, chèn, gộp và renumber theo diễn biến tự nhiên, miễn sau mỗi cụm đều audit BUG_BASE.
- Chương tu luyện phải lướt nhanh trừ khi phần tu luyện làm đổi thân phận, lộ cái giá, tạo đối thủ, mở chức nghiệp hoặc trả payoff đã gieo.
- Mưu mô là lợi ích, hắc thủ, người sau màn, chứng cứ, danh phận, viện lục / án thư / đạo tịch bị đổi, cái chết hoặc kết luận bị bẻ hướng. Không dựng theo mô hình câu đố phá án nếu người dùng không yêu cầu rõ.
- Tu sĩ chết trong tranh đấu là chuyện được phép và phải có hậu quả: mất lời chứng, đổi thế cờ, tạo thù, tạo nợ, sinh lời đồn hoặc ép người sống hành động.
- Không để chapter list tiết lộ bí mật trước reveal horizon do owner của project khóa. Phân biệt rõ tầng tác giả biết với tầng POV có thể thấy hoặc gọi tên.
- **Tiêu đề chương là reader-facing promise:** nó phải chạm đúng điện tích tự sự của chương nhưng không bắt buộc tóm tắt sự kiện. Tên riêng, vật mang nhân quả, câu hỏi, lời thoại, hành động, kết quả, cụm ngắn hoặc câu dài đều dùng được khi đúng trung tâm và mức spoiler. Không lấy một hình ảnh nhỏ chỉ vì nghe đẹp; cũng không biến mọi tên thành semantic label hành chính. Dùng `chapter-title-craft.md` để đặt tên, xử lý chương dài và audit dấu vết AI.

- Nếu phạm vi có **cổ sử / di tích / cấm địa / mystery dài / shared-universe**, chạy **gate thâm thời gian & mystery debt** trước khi chốt:
  1. Seed có phải vật/người/dấu vết cụ thể, hay chỉ một danh từ "cổ xưa"?
  2. Nhân vật hiện tại có lý do phải quan tâm ngay, hay lore đứng ngoài đời sống?
  3. Chapter card có phân biệt `fact / lời đồn / suy đoán / tuyên truyền / ký ức` không?
  4. Mỗi partial reveal có làm đổi lựa chọn, quan hệ, route, quyền tiếp cận hoặc nguy cơ không?
  5. Di tích/cấm địa từng có công dụng và có người hiện tại đang sống/dùng/giữ/tranh không?
  6. Một vật/nơi quay lại có đổi nghĩa hoặc trạng thái, hay chỉ cameo để gợi nostalgia?
  7. Đổi map có mang ít nhất một debt cũ sang, hay reset thành vòng `map mới → thiên tài mới → boss mới`?
  8. Nếu world-scale biến đổi công khai, phản ứng có đi qua người/ecology/dư luận/thiết chế phù hợp setting, hay narrator chỉ nói "thiên hạ chấn động"?
  9. Nếu có legacy character, main hiện tại còn giữ decisive agency và người cũ có giữ competence/identity không?
  10. Core mystery nào bắt buộc phải trả, mystery nào chỉ partial, mystery nào cố ý numinous? Nếu không có horizon, chưa được mở thêm "hố".
  11. Endgame element có seed/partial payoff từ trước, hay xuất hiện bằng một lore avalanche cuối truyện?
  12. Lột hết danh từ `Thái Cổ/Đế/Bất Hủ/Cấm Địa`; chapter list còn lịch sử, quan hệ và hậu quả thật không? Nếu biến thành dungeon RPG, **FAIL**.

- Trước gate câu chữ, chạy **gate chống chán / task hóa**: đọc riêng bảng chương theo thứ tự như một độc giả, tạm bỏ qua cột canon/ràng buộc. Nếu cảm giác chủ đạo là lịch học, lịch thi, log nhiệm vụ, biên bản công vụ, checkpoint cảnh giới hoặc chuỗi mini-arc đóng–mở sạch, phải quay lại sửa cấu trúc. Với mỗi cụm, hỏi: áp lực/mong muốn nào đang chạy, điều gì thực sự đổi, hậu quả nào còn lại, và có quá nhiều chương chỉ “làm đúng quy trình” hay không.

- Trong gate chống chán, khoanh riêng các card có động từ `giữ / trả / xin / chờ / đủ / được nhận`. Không kết luận bằng từ khóa; đọc cả cụm và đánh dấu **FAIL** nếu mục tiêu duy trì chưa được chuyển thành một cuộc giành lại có thời hạn, chủ thể đối nghịch, hậu quả đau và hành động đổi bàn. Chạy `scripts/audit-reader-pull.mjs` để bắt exact duplicate, semantic duplicate sau khi che title và vùng dùng câu khung; script chỉ là chẩn đoán, không thay biên tập.

- Trước gate câu chữ, nếu phạm vi có tuyến quan hệ/mất mát dài, chạy thêm **gate nhân quả cảm xúc**:
  1. Nếu xóa các câu gắn nhãn `yêu/thương/huynh đệ/sư đồ`, hành động trong chapter cards còn chứng minh được quan hệ không?
  2. Lựa chọn lớn hiện tại có tổ tiên nhân quả ở các chương trước không?
  3. Cái giá của lựa chọn có thật sự đổi cục diện hoặc quan hệ không?
  4. Mất mát cũ có để lại residue, hay cứ sang arc mới là nhân vật trở về mặc định?
  5. Khi người/nơi/vật cũ trở lại, ý nghĩa có đổi trước khi tác giả giải thích không?
  6. Sau đại cao trào, có cần một cảnh thang người để trả nợ cảm xúc thay vì thêm một chương báo cáo hay không?

- Nếu phạm vi có ensemble lớn, chạy **gate relationship graph**:
  1. Có cạnh quan trọng nào chỉ tồn tại qua nhãn mà không có lịch sử tương tác?
  2. A và B có đang được viết như cùng cảm nhận / cùng biết mọi thứ không?
  3. Bí mật, nợ, cách gọi và quyền thân mật có continuity qua chương không?
  4. Một lựa chọn công khai với A có làm người thứ ba / phe phái phản ứng hợp lý không?
  5. Nhân vật phụ có ít nhất một số quan hệ chức năng không đi qua main không?
  6. Có payoff tình cảm nào bị dồn quá xa sau hàng chục chương không có interaction history không?

- Nếu phạm vi có địa vực / hành trình dài, chạy **gate scene staging**:
  1. Mỗi nơi có `scene signature` riêng hay chỉ đổi tên nhưng vẫn cùng vật liệu?
  2. Route logic có đủ để phục kích, lạc đường, cứu viện và rút lui hợp lý không?
  3. Môi trường có thật sự gây quyết định / bất tiện / lợi thế không?
  4. Có motif thời tiết nào đang làm mood filter mặc định không?
  5. Khi quay lại nơi cũ, chapter card có chỉ ra điều đã đổi không?

- Nếu phạm vi có combat dài, chạy **gate combat causality**:
  1. Mỗi bên muốn gì ngoài `thắng`?
  2. Các chương trận đánh có đổi vị trí, thông tin, nguồn lực, thương tích hoặc điều kiện thắng không?
  3. Thương tích có mang continuity sang chương kế không?
  4. Chiêu / át chủ bài có chuẩn bị, availability và hậu quả bị lộ không?
  5. Quần chiến có giữ một POV/local thread đủ để độc giả không đọc thành báo cáo đại chiến?
  6. Sau trận, map, quan hệ, danh phận hoặc lực lượng có thực sự khác trước không?

- Sau khi viết xong một cụm danh sách chương, stage đang sở hữu task phải áp dụng **năng lực biên tập câu chữ** ngay trong lượt xử lý hiện tại. Đây là quality check nội bộ, không phải runtime stage hay approval gate độc lập:
  1. Đọc riêng toàn bộ tiêu đề theo thứ tự như đang xem mục lục và áp dụng `chapter-title-craft.md`. Mỗi tiêu đề phải tự nhiên trong tiếng Việt, đúng lời hứa của chương, không thô, không quá hành chính, không nhân cách hóa vô cớ và không mang cảm giác văn convert / đặt hàng loạt.
  2. Đọc lại từng câu tóm tắt thành tiếng. Sửa câu thiếu chủ thể, thiếu lượng từ (`một con`, `một sợi`), chồng danh từ, quan hệ bổ nghĩa mơ hồ, lược từ quá mạnh hoặc nối ý khiến người đọc phải đoán.
  3. Mọi thuật ngữ mới phải thuộc canon hoặc được định nghĩa ngay khi xuất hiện. Không dùng từ ghép nghe giống thuật ngữ tiên hiệp nhưng không có nghĩa rõ chỉ để tạo bí ẩn; nếu chưa có canon, thay bằng tiếng Việt trực tiếp.
  4. Kiểm tra **semantic center**: nếu chỉ đọc tiêu đề, độc giả có đoán được chương đang xử việc gì ở cấp khái quát không? Không đặt tên theo một hình ảnh nhỏ nếu chương thực chất xoay quanh biến cố khác.
  5. Kiểm tra **single-center**: tiêu đề kiểu `Giải Nghi Nhập Môn` thường đang ghép hai việc khác cấp. Chọn trục chính (`Nhập Môn` hoặc `Giải Nghi`) hoặc chia lại chapter nếu thật sự có hai đơn vị diễn biến độc lập.
  6. Kết quả khảo nghiệm / cảnh giới / tư chất được phép lên tiêu đề nếu nó là trung tâm và không phải twist cần giấu; vẫn viết theo sentence case tiếng Việt, ví dụ `Ngũ Hành linh căn trung phẩm`.
  7. Soát trùng nghĩa và trùng nhịp giữa các tiêu đề liền nhau; đổi những tiêu đề chỉ khác nhau ở một danh từ kỹ thuật hoặc theo cặp `nhãn ngắn → câu giải thích nhãn`. Chạy `scripts/audit-chapter-titles.mjs` và xử lý hết `ADJACENT_TITLE_OVERLAP` lẫn `SAME_BEAT_TITLE_OVERLAP`; sau đó vẫn đọc bằng mắt các card chung tóm tắt để bắt paraphrase đã đổi từ.
  8. Chạy riêng một lượt **chống giọng convert**. Không dùng cấu trúc dịch sát kiểu `Người + mệnh đề dài`, không đo hành vi đời thường bằng `một nhịp` nếu tiếng Việt tự nhiên không nói vậy, và không ưu tiên từ Hán Việt chỉ vì chúng nghe "tiên hiệp". Ví dụ: `Người Nhìn Hắn Lâu Hơn Một Nhịp` → `Nán Lại Một Ánh Nhìn`; `Dược Hương Phản Cắn` → `Dược Hương Gây Họa`; `Gió Khóa Kiếm Lộ` → `Gió Chặn Đường Kiếm`; `Cửa Ngưng Dịch Đã Ở Trước Mặt` → `Ngưng Dịch Đã Rất Gần`.
  9. Với từ ghép Hán Việt đã quen trong canon (`Ngũ Hành`, `Luyện Khí`, `Hành Đạo Viện`...), được giữ. Với từ chỉ dùng để làm câu "có vẻ cổ" (`thương lộ`, `kiếm lộ`, `phản cắn`...) thì ưu tiên cách nói Việt tự nhiên nếu không phải thuật ngữ riêng.
  10. Chỉ khóa danh sách chương sau khi đã sửa ngay các lỗi phát hiện được; không để ghi chú “sẽ biên tập sau”.
  11. Nếu sửa hàng loạt, dùng manifest `chapter ID → title cũ → title mới` và chỉ chạm cột tiêu đề / chuỗi mục lục tương ứng. Không dùng thay chuỗi toàn cục vì tên ngắn có thể nằm trong tên dài hoặc câu tóm tắt khác. Có thể dry-run rồi ghi bằng `scripts/rewrite-chapter-titles.mjs`.

## Gate chọn lọc từ comparative xianxia craft

Chỉ chạy gate tương ứng nếu chapter range thật sự có yếu tố đó.

### Gate progression economy

1. Vật/cơ duyên quan trọng đã có nguồn gốc và đường đến tay nhân vật hợp lý trước khi payoff chưa?
2. Có chapter nào chỉ "nhận thưởng" mà không tạo option/risk/obligation mới không?
3. Main có chuẩn bị dựa trên thông tin đã có hay dựa trên spoiler của outline?
4. Sau một mốc cảnh giới, loại việc/nơi/người mà nhân vật có thể tiếp cận có đổi không?
5. Có quá nhiều chương mua–luyện–dùng–đổi như vòng game không?

### Gate breakthrough epistemology

1. Mỗi đột phá lớn có prerequisite khác với "đủ năng lượng" không?
2. Trước khi "ngộ", nhân vật đã có đủ trải nghiệm hoặc va chạm để chuyển cách hiểu chưa?
3. Cảnh giới mới đổi permission/capability gì cụ thể?
4. Thiên kiếp/thử thách có chạm đường tu riêng hay chỉ tăng spectacle?
5. Thất bại phá cảnh có để lại tri thức, thương tích hoặc chi phí không?

### Gate ensemble social memory

1. Nhân vật phụ tái xuất có đời sống đã tiến không?
2. Group memory có làm tương tác sau khác tương tác đầu không?
3. Joke/callback có mutate hay lặp nguyên?
4. Có cạnh phụ-phụ và agenda ngoài main không?
5. Khi main vắng hàng chục chương, thế giới xã hội có heartbeat không?

### Gate institutional power

1. Mỗi phe lớn có interest vector và bất đồng nội bộ hợp lý không?
2. Danh phận/uy tín có tác động access hoặc liên minh không?
3. Public story có kênh lan tin và độ trễ hợp lý không?
4. Tranh luận đạo lý có dẫn tới lựa chọn/cái giá khác nhau không?
5. Side character lớn có stake riêng đủ để đôi lúc không cùng lợi ích với main không?

### Gate competence mystery

1. Reveal năng lực/thân phận đã có dấu vết tự nhiên từ trước chưa?
2. Người quan sát quan trọng có đổi cách hiểu theo những gì họ thật sự thấy, nghe hoặc trải qua không?
3. Có ai bị hạ IQ chỉ để main giữ bí mật không?
4. Khi bí mật lộ, cục diện xã hội/chiến thuật có đổi không?
5. Chapter card có buộc POV "không nghĩ" về điều họ biết chỉ để giữ twist không?



### Gate trường thiên progression — promise / arena / consequence

Chạy gate này khi chapter range thuộc truyện trường thiên huyền huyễn/progression hoặc đang dùng các pattern long-clock, cơ duyên, nghề phụ, giải đấu, đổi map, rival dài hạn.

1. **Promise lattice:** range hiện tại đang foreground tối đa vài lời hứa có nhân quả, hay mọi mystery/rival/resource cùng chen lên? Mỗi promise dài có heartbeat bằng hậu quả/người/vật thật, không chỉ được nhắc tên?
2. **Long clock:** nếu có lời hẹn xa, các chương giữa đang có đời sống và mục tiêu địa phương thật hay chỉ là “luyện để tới trận hẹn”?
3. **Arena continuity:** khi đổi địa vực/tông môn/học viện, danh tiếng, nợ, người, vật, thương tích hoặc trách nhiệm nào từ nơi cũ đi theo? Không được reset thành `người lạ bị khinh → chứng minh → sốc`.
4. **Resource biography:** cơ duyên/tài nguyên có người giữ, điều kiện tiếp cận, prerequisite, rủi ro và hậu quả sau khi đổi chủ không? Không chapterize thành `tìm → lấy → luyện → tăng cảnh`.
5. **Secondary path:** nghề phụ có người biết nghề, vật liệu/công cụ, giới hạn capability và quan hệ riêng không? Main không được học nghề bằng “nhìn cấu trúc rồi tối ưu”.
6. **Premodern craft / lột skin:** thay pháp khí bằng sản phẩm, Bách Công bằng xưởng, đệ tử bằng nhân viên. Nếu chuỗi chapter biến thành `tiếp nhận → phân việc → kiểm tra → xử lý → bàn giao → đánh giá`, **FAIL**. Viết lại bằng người–vật–tay nghề–nhân tình và hậu quả.
7. **Competition convergence:** giải/khảo hạch có làm hội tụ status, rival, resource, relationship hoặc faction không? Nếu chỉ là bracket để main thắng dần, cắt/nén/đổi cấu trúc.
8. **Victory spillover:** sau payoff lớn, ai mất lợi ích, ai chú ý, ai phải rời/đuổi/theo, quan hệ nào đổi? Không `thắng → nhận thưởng → reset`.
9. **Return:** trở về nơi/người cũ phải có `place memory + social memory + state difference`; không dùng return chỉ để biểu diễn cảnh giới.
10. **Many currencies:** progression trong range có đổi access/reputation/debt/knowledge/relationship/secrecy ngoài strength không? Ít nhất các mốc lớn phải mở/đóng phương án thật.
11. **NPC chức năng:** nhân vật mới có đời và mục tiêu ngoài vai trò `biết giá / biết trận / chữa thương / cấp vật / giải lore` không?
12. **Waveform repetition:** có hai–ba cụm liền nhau cùng nhịp `bị xem thường → chứng minh → đám đông sốc → được thưởng` hoặc `nhặt cơ duyên → luyện → lên cấp → đổi map` không? Nếu có, sửa nguyên nhân/loại pressure chứ không chỉ thay skin.

Nếu gate phát hiện vấn đề, sửa **cụm chương gây lỗi**, không thêm một chương giải thích để vá.

## Gate mục lục liên hoàn và nguồn motif

Chạy gate này trước khi khóa dàn ý nhiều cấp hoặc danh sách chương dài:

1. Ghép toàn bộ tiêu đề trong từng pha thành một chuỗi và đọc như mục lục. Chuỗi phải cho thấy tương đối `chủ thể → áp lực → bước ngoặt → cái giá → hướng chuyển pha`; nếu chỉ giống nhật ký công vụ, bảng xếp hạng, lịch tu luyện hoặc báo cáo chiến trận, phải sửa lại trọng tâm chương chứ không chỉ tô chữ.
2. Gạch các từ mang giọng vận hành hiện đại như `hệ thống`, `dữ liệu`, `tối ưu`, `nâng cấp`, `xếp lịch`, `quản trị`, `nạp lại`, `báo cáo`. Không cấm tuyệt đối ở ghi chú kỹ thuật; trong phần truyện, ưu tiên người, vật hoặc thiết chế có thật trong thế giới: sư thừa, ấn tín, trận mạch, tàng các, bản trình công, khí cụ, món nợ, lời thề và hậu quả.
3. Không “tiên hiệp hóa” bằng cách thay mọi từ bằng Hán–Việt. Câu chỉ đạt khi vật mang nhân quả thuộc world building và người đọc hiểu ai đang làm gì, vì sao việc ấy nguy hiểm hoặc đáng chờ.
4. Cùng một chapter card xuất hiện ở Level IV, Level V và danh sách chương phải dùng chung một tiêu đề. Mỗi lượt đổi tên phải soát cả ba tầng; không để mục lục và action chain kể hai mạch khác nhau.
5. Với mỗi motif lấy từ idea registry hoặc motif bank, ghi liên kết nguồn và một câu nêu chức năng hiện tại (`gây áp lực`, `trả lời hứa`, `đổi quan hệ`, `mang hậu quả`, `chuyển pha`). Mã motif đứng riêng không chứng minh motif đã được triển khai, và motif không phải quota phải nhét đủ.
6. Sau khi sửa, đọc lại riêng chuỗi tiêu đề một lần nữa mà không nhìn tóm tắt. Nếu không nhận ra tương đối mạch truyện, gate chưa qua.
