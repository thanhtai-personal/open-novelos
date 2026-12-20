---
name: genre-xianxia-vi
description: Genre capability tiếng Việt dùng chung cho truyện tiên hiệp, huyền huyễn; hỗ trợ không khí thể loại, lời văn, thế giới tu luyện, nhịp kể và chẩn đoán lệch phong cách theo dự án.
---

# Tiên hiệp

## Use

Compose pack này với Vietnamese Language Core, project style, character voice và scene craft trong Context Package duy nhất. Writer dùng gợi ý; Critic dùng benchmark; Reviser chỉnh prose nhưng giữ semantic events.

Pack này lo lời văn của thể loại. Craft dựng cảnh tiên hiệp (tả cảnh sơn môn, đấu pháp, đột phá/thiên kiếp, xã hội tu chân, trường thiên) nằm ở `@novelos/skills/novel-writing/references/xianxia-writing.md`; Writer nạp file đó cùng pack này khi viết tiên hiệp/huyền huyễn.

## Runtime capsule

- Register mặc định: neutral-classical.
- Lexicon ưu tiên: tu luyện, linh lực, cảnh giới, tông môn, pháp bảo, kiếm ý.
- Xưng hô tham khảo: ta/ngươi; vãn bối/tiền bối; đệ tử/sư phụ.
- Imagery: mây, núi, chuông, trúc, linh quang; kiểm lịch sử lặp trước khi dùng.
- Động từ: vận khí, kết ấn, ngự kiếm, phá cảnh.
- Hội thoại: Kính mà không rườm lễ. Phân biệt đồng môn, trưởng bối và đối địch.
- Cliché chịu penalty: một tia dị sắc lóe qua; uy áp khủng bố; đồng tử co rút.
- Tránh: lạm dụng bạch y và trăng lạnh; biến chiến đấu thành bảng chỉ số.

Khi cần benchmark hoặc danh sách có cấu trúc, đọc đúng file liên quan: `lexicon.yml`, `register.yml`, `pronouns.yml`, `imagery.yml`, `verbs.yml`, `dialogue.yml`, `cliches.yml`, `avoid.yml`, `examples.md`, `tests.yml`.

**Nạp dữ liệu qua NovelOS Cloud:** nội dung các tệp trên là reference riêng, không nằm sẵn trong `instructionMd`. Sau khi đọc skill bằng `getStorySkill`, dùng từng giá trị chính xác trong `referencePaths` làm `referencePath` cho `getStorySkill` để lấy `referenceMd`. Không tự ghép đường dẫn và không cho rằng chỉ đọc skill chính là đã đọc các tệp dữ liệu.

- Writer chỉ nạp nhóm cần cho cảnh: thuật ngữ dùng `lexicon.yml`; register/xưng hô dùng `register.yml` và `pronouns.yml`; hình ảnh/động từ dùng `imagery.yml` và `verbs.yml`; hội thoại dùng `dialogue.yml`; đối chiếu câu mẫu dùng `examples.md`.
- Critic/Reviser có thể đọc thêm `cliches.yml` và `avoid.yml` khi chẩn đoán lặp từ, convert hoặc lệch register.
- `tests.yml` là benchmark/contract cho đánh giá và hồi quy, không phải checklist bắt buộc áp vào mọi câu hoặc quota phải sửa.
- Các tệp này là dữ liệu genre dùng chung. Project glossary, canon, voice profile và chỉ dẫn hiện tại của tác giả luôn ưu tiên; không suy ra tên riêng, lore hay giọng kể riêng từ chúng.

## Nguyên tắc thể loại dùng chung — tiên hiệp & huyền huyễn

**Mục đích:** Gợi ý cách sáng tác tiểu thuyết tiên hiệp, huyền huyễn cho **mọi dự án NovelOS**, không đại diện cho một truyện, một hệ tu luyện hay một gu cá nhân. Tiên hiệp có thể thiên về cầu đạo, phàm nhân tu tiên, thần thoại, tranh bá, gia tộc, tông môn, đô thị tu chân hoặc sinh tồn; huyền huyễn có thể thiên về bí ẩn, đại thế, dị giới, thăng cấp, hard-magic hoặc huyền thuật mơ hồ. **Không khóa tất cả vào một giọng sử thi, cổ phong, khắc nghiệt hay một mức độ giải thích duy nhất.**

### Nguyên tắc có thể vận dụng tùy tác phẩm

- **Quy mô phù hợp bối cảnh và cấp sức mạnh.** Cảnh có thể rất nhỏ, ấm áp, hài hước hoặc tĩnh tại; khi thế giới/cường giả ở tầm lớn, hãy giúp người đọc cảm thấy sự chênh lệch qua hiện tượng, ảnh hưởng, khoảng cách hoặc phản ứng. Không ép phóng đại mọi cảnh, cũng không vô tình thu nhỏ đại chiến hoặc biến hóa thiên địa thành hoạt động thường ngày chỉ vì nhân vật chính có góc nhìn thấp.
- **Xã hội theo logic của thế giới hư cấu.** Tông môn, tiên triều, học phủ, gia tộc, bộ tộc, giáo phái hay đô thị tu chân được phép có bộ máy, công việc và đời sống riêng. Cách vận hành phải do thiết lập, tu vi, truyền thừa, vật lực, quan hệ và lịch sử của **từng dự án** quyết định. Tránh tự sao chép khuôn hành chính, trường học hay doanh nghiệp hiện đại vào một thế giới cổ phong chỉ vì dễ triển khai; **không cấm xã hội hiện đại hoặc cấu trúc quản trị khi thể loại và canon chủ ý có chúng**.
- **Miêu tả chọn đúng trọng tâm.** Một vài nét đặc trưng có thể gợi cảnh rộng hơn hàng loạt chi tiết ngang nhau; lược bỏ điều đang che mất biến cố hoặc cảm xúc chủ đạo. Tuy nhiên cảnh khảo cứu, sinh hoạt, luyện chế, trận pháp hay phong vật được miêu tả kỹ khi đó chính là sức hút mà tác giả muốn tạo.
- **Hệ thống sức mạnh phục vụ truyện.** Có thể viết thần thông huyền bí không cần chứng minh theo vật lý hiện đại; cũng có thể viết một thế giới hard-magic có luật rành mạch. Mức giải thích do tác giả, độc giả mục tiêu, canon và tình huống quyết định. Chỉ tránh **tự áp** công thức khoa học, bảng đo hay luật mới lên một cảnh không cần chúng; không thay thế các giới hạn năng lực đã chốt.
- **Nhân vật có động lực đa dạng.** Tu luyện có thể là cầu trường sinh, cầu đạo, tranh lợi, tự do, tình nghĩa, báo thù, tò mò, bảo vệ người thân hoặc lý tưởng. Không mặc định tất cả hành động là tối ưu tài nguyên; cũng không loại bỏ tài nguyên và mưu lược khỏi những truyện coi đó là trục chính.
- **Linh hoạt về nhịp và thẩm mỹ.** Có thể mở cảnh bằng kỳ quan, đối thoại, hành động, vật nhỏ, bí ẩn hay đại chiến. Không buộc mỗi cảnh đi qua một checklist xung đột–trả giá–hậu quả, quota thuật ngữ hoặc một kiểu kết chương.

### Cách tự đánh giá theo ngữ cảnh

Bốn **tín hiệu cần cân nhắc**, không phải bốn lệnh cấm:
1. **Quy mô bị thu nhỏ ngoài ý muốn:** cảnh không thể hiện tầm vóc mà chính cốt truyện đã hứa hẹn.
2. **Hiện đại hóa ngoài chủ đích:** người kể áp thiết chế/tư duy không thuộc bối cảnh đã chốt.
3. **Chi tiết dàn đều:** cảnh lan man, thiếu tiêu điểm hoặc che lấp chuyển biến quan trọng.
4. **Giải thích quá mức:** thuyết minh cơ chế làm yếu kỳ ảo, căng thẳng hoặc cảm xúc.

Chỉ nhận xét khi có bằng chứng trong văn bản và lệch khỏi **ý đồ tác giả của chính dự án**. Một tác phẩm cố ý thiên về hậu cần, sinh hoạt tông môn hoặc luật tu luyện chặt chẽ **không mắc lỗi** chỉ vì nó khác một kiểu tiên hiệp thần thoại. Critic chẩn đoán, Reviser chỉ sửa góp ý thực chất; không tạo stage, quyền duyệt, luật canon hay bắt buộc thêm cảnh.

### Giới hạn thẩm quyền

Lời tác giả, thể loại cụ thể, canon và writing profile của PROJECT có quyền ưu tiên. Không chép các tên riêng, lịch sử, nhân vật, cảnh giới, sự kiện, địa danh hay lựa chọn thẩm mỹ độc hữu của bất kỳ truyện nào vào skill chung. Huyền sử, dã sử và văn hóa chỉ là **nguồn cảm hứng tùy chọn**, không phải yêu cầu phải mô phỏng lịch sử. Giữ tiếng Việt tự nhiên theo ngữ cảnh; không mượn nguyên văn tác phẩm khác.

## Xây dựng truyện dài kỳ tiên hiệp

Khi dựng outline, chapter map hoặc viết một đoạn truyện dài kỳ, dùng hệ tu luyện như một nguồn tạo lựa chọn, giới hạn, quan hệ và hệ quả — không như thước đo duy nhất của tiến bộ.

### Tiến triển tu luyện có ý nghĩa

Mỗi bước tăng trưởng lớn cần trả lời được, theo cách phù hợp với truyện:
- Nhân vật hiện có thể làm điều gì mà trước đó không thể?
- Họ tiếp cận được ai, nơi nào, truyền thừa, nghề nghiệp hoặc trách nhiệm nào?
- Người khác nhìn nhận, e dè, kỳ vọng hay lợi dụng họ ra sao?
- Điều gì trở nên nguy hiểm hơn hoặc bị đánh đổi?
- Thay đổi này bắt nguồn từ trải nghiệm, tri thức, rèn luyện, lựa chọn hay cái giá nào đã được tích lũy?

Không đòi mỗi tiểu cảnh phải trình bày đủ các câu hỏi. Đây là cách kiểm tra một mốc tiến triển có làm đổi đời sống và lựa chọn, chứ không chỉ đổi tên cảnh giới.

### Tông môn và đời sống tu hành

Tông môn là cộng đồng có lịch sử, truyền thừa, người sống và các lợi ích khác nhau. Khi phù hợp, thể hiện qua:
- quan hệ sư đồ, đồng môn, trưởng bối, người truyền nghề và người giữ tri thức;
- công việc, sinh kế, luyện khí/luyện đan, chăm sóc linh điền, tu sửa động phủ, vận chuyển, hộ tống và trao đổi;
- tài nguyên, cơ hội tiếp cận, nợ nhân tình, danh tiếng, quy củ và bất đồng nội bộ;
- những người tu vi thấp, người làm nghề, gia quyến và người không trực tiếp tranh đoạt đỉnh cao;
- các phe phái tự theo đuổi mục tiêu ngay cả khi nhân vật chính vắng mặt.

Đừng biến mọi tông môn thành công sở/học viện hiện đại, nhưng cũng đừng mặc định chỉ có trưởng lão và thiên tài. Cách tổ chức phải theo thiết lập và khí chất cụ thể của từng truyện.

### Cơ duyên, truyền thừa và tài nguyên

Một cơ duyên đáng nhớ cần có đường đến tay, điều kiện tiếp cận, người tranh chấp hoặc lý do nó bị bỏ lại, rủi ro và hệ quả sau khi đổi chủ. Truyền thừa phải gắn với người giữ, cách truyền, giới hạn, điều kiện hiểu/tu luyện và trách nhiệm có thể đi kèm. Không để vật phẩm quan trọng xuất hiện chỉ vì cần giải quyết một nút thắt.

### Đổi nhịp kể thay vì lặp vòng

Không mặc định mỗi chặng đi theo vòng `đổi địa vực → gặp thiên tài → tranh đấu → thắng → nhận cơ duyên → tăng cảnh giới`. Có thể luân phiên khám phá, luyện tập, quan hệ, nghề nghiệp, sinh hoạt, mưu cục, tranh chấp, cứu viện, thất bại, trở về và hậu quả. Mỗi lựa chọn nhịp phải xuất phát từ tình thế hiện tại và để lại điều gì đó có nghĩa.

## Tiên hiệp — nhịp kể và khí chất (style advisor)

- Với cảnh thường ngày, ưu tiên hành động cụ thể, quan hệ, vật dụng, sinh kế và hệ quả hơn việc xếp thuật ngữ; với giao chiến/phá cảnh, thay đổi độ dài câu theo áp lực và POV.
- Kể qua thân thể, âm thanh, khoảng cách và phản ứng trước khi giải thích đạo lý/công pháp; cảnh tĩnh cho phép khoảng lặng, không buộc mọi đoạn thành lời hùng biện.
- Giọng sư đồ, đồng môn, tán tu, trưởng lão phân biệt bằng quan hệ và điều được phép nói, không chỉ bằng kính ngữ. Giữ biên độ cổ phong theo project profile, không tự tăng mật độ Hán–Việt.
- Phong cách là hướng dẫn biểu đạt, **không** là giấy phép mô phỏng nguyên văn tác giả, thêm lore, thay đổi chiến lực hoặc ép tỷ lệ câu/thoại. Viết tiếng Việt tự nhiên và tuân thủ project glossary.
- Nếu draft có sự kiện vượt cấp, thương tích, vật phẩm hay cơ chế đáng nghi, dùng specialist `xianxia-power-consistency` trong Critic để **DIAGNOSE**, không sửa canon qua pack văn phong.

## Authority

Project glossary và canon luôn thắng pack. Pack không thêm worldbuilding, sửa tên riêng, sửa canon, commit state hay tạo pipeline riêng. Cliché là penalty theo ngữ cảnh, không phải blacklist tuyệt đối.

## Kiểm tra dùng ý và dùng từ — chống thuật ngữ giả, tên dàn ý thô

Áp dụng cho tên arc/node dàn ý, tóm tắt tình tiết, lời kể và đối thoại. **Sửa cách hiểu trước khi sửa câu chữ.** Không thay một cụm tối nghĩa bằng một cụm Hán–Việt hoa mỹ khác.

1. **Giải nghĩa sự việc bằng tiếng Việt thông thường:** ai đang làm gì, với ai/cái gì, vì sao, bằng khả năng nào, hậu quả ra sao? Nếu không giải nghĩa được, đánh dấu `SEMANTIC_UNCLEAR`, quay lại đọc canon và ngữ cảnh; không tự đặt thuật ngữ để che khoảng trống.
2. **Kiểm tra quan hệ khái niệm:** quyền lực, lãnh thổ, sinh linh, cảnh giới, giới vực, thiên đạo, tài nguyên và trách nhiệm là những phạm trù khác nhau. Không tự biến hành động trấn thủ/bảo vệ/chiếm đoạt thành một chế định pháp lý, hoặc ngược lại. Không suy ra cơ chế thế giới chỉ từ nhan đề.
3. **Kiểm tra tính tự nhiên của tổ hợp từ:** từng chữ đúng không bảo đảm cả cụm có nghĩa. Thử diễn đạt lại thành câu ngắn tự nhiên, đọc thành tiếng, kiểm tra sắc thái và khả năng hiểu nhất quán. Hán–Việt chỉ dùng khi chính xác và hợp văn cảnh; không cộng các từ trang trọng để tạo vẻ cổ phong.
4. **Kiểm tra register:** phân biệt nhãn phân tích nội bộ với tên hiển thị cho độc giả. Những từ như “sinh thái”, “cơ chế”, “quyền”, “hệ thống” không tự động sai; chỉ sửa khi làm lệch ý, sai bối cảnh hoặc khiến tên truyện giống đề mục hành chính/học thuật ngoài chủ đích.
5. **Đặt tên sau khi hiểu trục truyện:** tên dàn ý cần gợi đúng biến cố, nhân vật, lựa chọn hoặc hệ quả cốt lõi. Không ghép danh sách chủ đề thành một tiêu đề nếu các chủ đề không tạo thành một ý thống nhất. Khi chưa đủ canon, giữ tên làm việc trung tính và ghi rõ cần xác minh.
6. **Rà soát hai chiều:** sau khi sửa từ, đọc lại để xác nhận ý không đổi; sau khi sửa ý, đối chiếu canon, quan hệ nhân quả và quyền biết của POV. Không sửa canon chỉ để hợp thức hóa câu mới.

### Ví dụ chẩn đoán, không phải danh sách từ cấm

- “Quyền giữ giới”: `SEMANTIC_UNCLEAR` + `COLLOCATION_AWKWARD`. “Quyền” gợi thẩm quyền; “giữ giới” không chỉ rõ trấn thủ, bảo vệ hay chi phối thế giới. **Không đề xuất tên thay thế cố định** khi chưa đọc node và canon.
- “Ngoại tầng: lưu vong, sinh thái và quyền giữ giới”: `TITLE_TOPIC_STACKING` + `REGISTER_MISMATCH` khi dùng làm tên arc tiên hiệp mà không có dụng ý học thuật. Cần xác định xung đột chính, không chỉ thay “sinh thái” bằng “thiên địa”.
- “Tranh đoạt quyền quản lý giới vực”: chỉ phù hợp nếu canon thật sự có thiết chế giao quyền quản lý; nếu thực chất là tranh đoạt sức mạnh hoặc quyền sinh tồn thì **sai ý**, dù câu đúng ngữ pháp.

Critic phải nêu **trích đoạn, lỗi nghĩa hay lỗi chữ, căn cứ ngữ cảnh/canon, tác động lên cách hiểu của độc giả, hướng sửa**; được phép kết luận không có lỗi. Reviser chỉ sửa sau khi xác định nghĩa, giữ nguyên diễn biến, quyền hạn, chiến lực và canon. Đây là hướng dẫn chất lượng, **không tạo cổng duyệt cứng**, blacklist từ vựng hay quyền ghi dữ liệu mới.
