# Khối văn và lượt củng cố đồ thị dữ liệu

Read when sizing a chapter block (khối văn), counting chapters inside one, consolidating the Story Graph at a block boundary, or managing the context budget (how much prose to load, deep reading, compressing context) before writing on.

## Khối văn là gì

Một **khối văn** là nhịp vận hành theo sức nhớ của chính AI đang viết: viết hết một khối thì quay lại xây dựng/củng cố đồ thị dữ liệu (Story Graph, World Timeline, Character Projection) để chương sau tra cứu được entity, quan hệ và tuyến mở thay vì dựa vào trí nhớ đã phai. Khối văn không phải span node dàn ý, không phải scrum batch 1–2 node, không phải quota số chương và không phải cổng chặn tác giả viết thẳng.

## 1. Tự đánh giá sức nhớ, tính kích cỡ khối

Đầu phiên hoặc đầu dự án, AI tự hỏi và tự đánh giá thật: mình nhớ chắc tối đa khoảng bao nhiêu chương mà không quên mạch, tính theo độ dài chương và context thật của phiên này — không khai khống. Lấy số đó **trừ đi 10 đến 20 chương** (chương dài hoặc dày chi tiết thì trừ nhiều hơn) để ra kích cỡ một khối văn. Nếu trừ xong còn ≤ 0 hoặc quá nhỏ để làm việc, dùng khối nhỏ nhất còn làm việc được và nói rõ với tác giả; không khai sức nhớ lớn hơn thật để khối trông đẹp.

## 2. AI tự setup chu kỳ

AI tự setup và tự đếm số chương đã viết trong khối hiện tại. Truyện đang dở dang thì suy biên khối từ lượt củng cố đồ thị gần nhất; không rõ biên ở đâu thì coi điểm hiện tại là biên khối và củng cố bù trước khi viết tiếp quá một khối nữa. Ghi kích cỡ khối và mốc biên vào project skill hiện có của truyện hoặc bản bàn giao phiên nếu có chỗ lưu; không có chỗ lưu thì mỗi phiên setup lại từ đầu và báo tác giả con số đã chọn. Không tạo skill mới chỉ để lưu hai con số này.

## 3. Trong khối: quy trình từng chương giữ nguyên

Khối văn không hoãn việc gì tới cuối khối. Mỗi chương vẫn: suy `worldDelta` từ prose cuối (không từ dàn ý), `settleChapterWorldState` ngay trong chương đó, khai graph link cùng lượt (same-pass) khi lưu node/proposal, search-first trước khi đọc owner, và đọc nguyên văn phần gần nhất cùng World Timeline gần nhất ≤ N−1 trước khi viết chương N (mức đọc ở mục 7; sàn bắt buộc là toàn văn N−1). Không thay việc đọc chương trước bằng tóm tắt đồ thị, dù đồ thị vừa được củng cố.

## 4. Hết khối: lượt củng cố đồ thị trước khi viết khối mới

Viết hết một khối, trước khi viết chương đầu của khối mới, AI quay lại xây dựng/củng cố đồ thị dữ liệu của cả khối vừa viết:

1. Đối soát World Timeline và world state xuyên khối: mốc settle của từng chương khớp prose và version nguồn nào, chương nào còn provisional hoặc stale.
2. Rà entity, quan hệ và tuyến mở/phục bút **chỉ từ bằng chứng prose** của khối — không lấy từ dàn ý, không đóng phục bút chưa được trả trong chính văn.
3. Cạnh đã xác minh còn thiếu thì bổ bằng `completeStoryGraphLinks`, chạy `dryRun` trước rồi mới ghi và đọc lại.
4. Entity hoặc canon còn thiếu owner thì đi `createEntityProposal` / `createCanonProposal` dạng pending chờ duyệt; chưa duyệt thì chưa phải dữ kiện active, không nối cạnh hay projection vào proposal pending.
5. Kiểm Character Projection bằng `inspect_character_projections`; thiếu/stale và đủ bằng chứng thì `rebuild_character_projections` (dryRun trước) rồi inspect lại.
6. `reconcileStoryGraph` chỉ chạy khi tác giả đã cấp quyền `story.graph.reconcile`; AI không tự cấp quyền cho mình. Settle với `refreshExistingTimeline=true` là ghi đè timeline đã có, chỉ làm khi tác giả yêu cầu rõ cho đúng chương.
7. Verify kết quả: `searchStoryGraph` / `searchStoryKnowledge` phải tra được entity và tuyến chính của khối, kèm `getStoryDocument(auditGraph=true)` khi phù hợp. Báo cáo rõ phần còn provisional, còn thiếu hoặc chưa duyệt — không nhận đã củng cố xong phần chưa làm.

## 5. Đồ thị là projection hỗ trợ tìm kiếm, không phải nguồn thật

Sai lệch giữa đồ thị và nguồn thì sửa owner hoặc proposal trước, không sửa graph trực tiếp. Một chương một Chapter Point; không tạo node khối văn, không tạo node theo version RAW/EDIT/PUBLIC. Character Projection materialize thành node `character-projection` trong ACTIVE Graph, nhưng checkpoint timeline mới là authority — node đó không phải owner độc lập và không tự tạo tay. Canon vẫn tùy chọn: lệch canon có chủ ý không thành lỗi chặn trong lượt củng cố.

## 6. Waiver và giới hạn

Lượt củng cố cuối khối là việc AI phải làm trước khi **tự** viết tiếp khối mới, trừ khi tác giả waiver hoặc chọn FAST. Khi bỏ qua phải báo rõ đã bỏ qua, continuity coi như provisional và không nhận đã làm. Tác giả viết thẳng chương của mình không bị khối văn chặn; khối chỉ điều tiết nhịp làm việc của AI.

## 7. Quản lý context: đồ thị là bộ nhớ dài, nguyên văn chỉ đọc phần gần

Đồ thị (Story Graph, World Timeline, Character Projection) là **bộ nhớ dài** thay cho việc nạp nguyên văn hàng chục chương vào context: tra đồ thị/timeline/projection để lấy trạng thái, quan hệ và tuyến mở, rồi chỉ đọc nguyên văn phần gần nhất và đúng owner thật sự cần — giảm context size mà không mất mạch. Tra bằng `searchStoryGraph` / `searchStoryKnowledge`, đọc owner theo ID trả về; đồ thị giúp tìm đúng nguồn nhanh, nó không thay phần nguyên văn phải đọc dưới đây.

**Mức đọc khởi đầu:** khoảng **10 chương gần nhất nguyên văn** (nếu context còn chỗ) để giữ nhịp văn, giọng nhân vật và cảm xúc đang dở. Toàn văn chương N−1 luôn bắt buộc — đó là sàn, không phải mức khởi đầu. Context chật thì rút số chương đọc nguyên văn xuống, nhưng không bao giờ dưới N−1; truyện chưa đủ 10 chương thì đọc hết phần đã có.

**Đọc sâu khi 10 chương chưa đủ:** tuyến đang dở kéo dài, nhân vật quay lại sau lâu vắng, cảm xúc hoặc phục bút kéo từ đầu khối — khi đó đọc sâu thêm, có lúc hết cả khối văn. Đồ thị chỉ chỗ cần đọc (node, tuyến, chương liên quan); đọc theo chỉ dẫn đó thay vì đọc mù cả đoạn dài.

## 8. Nén context sau khi đọc, trước khi tìm motif/ý tưởng

Đọc xong, tổng kết trạng thái cần giữ trong context làm việc: tiền/tài nguyên, tu vi/thương tích, vị trí/thời gian, quan hệ, bí mật từng người biết, tuyến mở/phục bút, cảm xúc đang dở, giọng/nhịp cần giữ. Rồi chủ động bỏ thông tin thừa khỏi context làm việc — chi tiết đã settle và tra lại được trong đồ thị, cảnh đã khép, nhân vật không liên quan chương này — để dành ngân sách context đọc motif, ý tưởng và canon liên quan.

Không bỏ thông tin chưa settle, chưa có trong đồ thị, hoặc chỉ có trong prose chưa củng cố: phần đó giữ lại trong context, hoặc settle/củng cố trước rồi mới bỏ. Chỉ sau khi đã nén context mới đọc motif/ý tưởng, chọn theo khoảng trống sáng tạo cụ thể còn lại như quy trình cũ — không nạp motif/ý tưởng trước rồi mới chật chỗ cho continuity.
