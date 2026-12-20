# Story-First Overtechnicalization Guard

## Mục tiêu

Dàn ý và prose phải phục vụ **câu chuyện trước, cơ chế sau**.

Canon có thể rất chi tiết để giữ tính nhất quán. Nhưng độc giả không cần nhìn thấy toàn bộ máy móc hậu trường. Khi một chi tiết công pháp, cảnh giới, luật thế giới hoặc thiết chế đã đủ đúng để không phá cục, ưu tiên tiếp tục kể chuyện thay vì dừng lại chứng minh nó đúng.

## Hợp đồng đầu ra dành cho tác giả

Dàn ý có thể cần dữ liệu có cấu trúc để máy kiểm tra continuity, nhưng **schema
là dữ liệu vận chuyển, không phải bố cục trình bày**. Mặc định tách hai lớp:

1. **Thân dàn ý** mở bằng câu chuyện. Mỗi đơn vị cho thấy một người cụ thể ở
   một tình thế/hình ảnh cụ thể, họ muốn và làm gì, lực nào chống lại họ, lựa
   chọn quyết định, cái giá/hậu quả và điều gì kéo sang đơn vị sau.
2. **Dữ liệu NovelOS / continuity sidecar** giữ ID, parent, status, owner,
   capability/reveal lock và audit evidence. Đặt sau thân dàn ý, thu gọn hoặc
   lưu ở artifact máy đọc; không xen một ma trận trường vào giữa mạch kể.

Các bảng `state / pressure / capability / residency / access / owner / audit`
là worksheet để suy nghĩ, không phải danh sách trường bắt buộc phải xuất. Chạy
audit trong im lặng. Chỉ surface một finding khi nó buộc phải sửa tình tiết hoặc
cần tác giả chọn một quyết định làm đổi canon.

Một đơn vị story-facing mặc định chỉ cần:

- **Chuyện diễn ra:** một đoạn có hành động và đối kháng cụ thể;
- **Lựa chọn quyết định:** nhân vật tự chọn gì;
- **Cái giá / hậu quả:** điều gì mất đi hoặc tình thế đổi ra sao;
- **Móc nối:** hậu quả nào tự gây ra chặng kế tiếp.

Không materialize toàn bộ `MASTER → movement → phase → arc → chapter` trong một
lượt chỉ để chứng minh độ đầy đủ. Chốt độ phân giải đang làm; tầng dưới chỉ mở
khi nó giúp ra quyết định tiếp theo. Số lượng movement/phase/arc đi theo nhân
quả tự nhiên, không theo quota.

### Kiểm tra đọc liền

Ẩn toàn bộ sidecar rồi đọc riêng thân dàn ý. REVISE nếu:

- không thể kể lại chuyện gì vừa xảy ra và vì sao chặng sau phải đến;
- metadata, nhãn trường hoặc bảng audit dài hơn phần kể chuyện;
- nhiều đơn vị liên tiếp mở bằng trạng thái/capability thay vì người, hành động
  hoặc hình ảnh;
- `UNKNOWN` được dùng để né sáng tạo tình tiết trong generative space. Chỉ hard
  canon chưa có quyền quyết định mới phải dừng ở UNKNOWN/author decision.

Ví dụ cần tránh:

> Capability đạt ngưỡng; access chuyển OPEN; continuity PASS; nhân vật hoàn tất
> điều kiện để sang phase kế.

Ví dụ story-facing:

> Người học đồ giành được đường qua núi, nhưng phải bỏ mặc người duy nhất biết
> tung tích quê cũ. Khi anh quay lại, dấu chân của kẻ ấy đã dẫn về phía cấm địa.

## Thứ tự ưu tiên khi chọn nội dung đưa lên mặt truyện

```text
tình tiết đang xảy ra
→ mong muốn / lựa chọn / mất mát của nhân vật
→ hình ảnh, quy mô, cảm giác và hậu quả
→ bí ẩn / điều chưa hiểu khiến độc giả muốn đọc tiếp
→ chỉ sau đó mới tới lượng cơ chế tối thiểu cần để không gây nhầm
```

Không đảo thành:

```text
định nghĩa → phân loại → điều kiện → cơ chế → ngoại lệ → cuối cùng mới có chuyện xảy ra.
```

## Quy tắc “surface first”

Với công pháp, thuật pháp, cảnh giới, đại trận, Thiên Đạo, thần thoại cao tầng hoặc không gian kỳ vĩ:

1. **Cho thấy trước.**
   - trời tối đi;
   - núi nghiêng;
   - một pháp tướng che kín chân trời;
   - người xung quanh không dám ngẩng đầu;
   - một kiếm làm mây bị xé thành hai tầng;
   - một giới môn mở ra và khí tức phía sau khiến người sống khó thở.

2. **Cho nhân vật phản ứng.**
   - sợ;
   - muốn;
   - nhận ra khoảng cách;
   - buộc phải đổi kế hoạch;
   - nhớ tới một lời truyền;
   - hiểu rằng mình đang đứng trước thứ vượt khỏi kiến thức hiện tại.

3. **Chỉ giải thích phần đang cần để quyết định.**
   - nếu nhân vật chỉ cần biết “đòn này không thể đỡ trực diện”, đừng giảng cấu tạo của đòn;
   - nếu chỉ cần biết “cánh cửa này không dành cho tầng của hắn”, đừng thuyết minh toàn bộ hình học không gian;
   - nếu cảnh giới cao hơn chỉ cần tạo cảm giác vực sâu, không cần đưa schema progression vào prose.

## Explanation budget

Một cơ chế chỉ đáng được giải thích trực tiếp khi ít nhất một trong các điều sau đúng:

- hiểu nó **thay đổi lựa chọn ngay trong cảnh**;
- hiểu sai nó sẽ khiến độc giả hiểu sai kết quả quan trọng;
- nhân vật đang chủ động học / thử / phá cơ chế và bản thân quá trình ấy là drama;
- reveal cơ chế chính là payoff của một mystery đã được xây;
- chi tiết đó có giá cảm xúc, chiến thuật hoặc kinh tế ngay lập tức.

Nếu không thuộc các trường hợp trên, giữ nó ở canon/author notes.

## Công pháp và cảnh giới

Canon phải nhất quán, nhưng prose không phải sách giáo khoa tu luyện.

Ưu tiên biểu hiện:

- một người vừa phá cảnh đi vào phòng khiến đèn lửa cùng thấp xuống;
- thần thức mở rộng làm tiếng nói ngoài sân bỗng rõ như ở bên tai;
- một kiếm trước đây cần ba nhịp nay chỉ cần một lần rút;
- đối thủ cùng cảnh nhưng nền tích lũy khác khiến người đọc cảm được chênh lệch qua nhịp đánh;
- phá cảnh làm đổi cách nhân vật nhìn thấy trời đất, không cần liệt kê toàn bộ prerequisite.

Sai một tiểu tiết cơ chế có thể sửa sau. Một cảnh đúng cơ chế nhưng không có cảm xúc, lựa chọn hay hình ảnh đáng nhớ là thất bại lớn hơn.

## Mythic scale

Nhân vật thần thoại lớn nên được cảm như **một sự kiện sống**, không phải một mục từ bách khoa.

Khi Yêu Hoàng, Tổ Vu, Đại Thánh, Dương Tiễn, Na Tra, Ngộ Không hoặc tồn tại tương đương xuất hiện:

- trước hết cho thấy họ làm cả cục diện đổi thế nào;
- dùng hình tượng, khí chất, pháp bảo/đặc trưng nhận diện ở mức vừa đủ;
- cho quan hệ cũ, danh dự, thù hận, phe đứng và lựa chọn hiện tại tạo drama;
- không mở đầu bằng cảnh giới + đạo chủ + chức danh + danh sách năng lực;
- không để nhân vật đứng giảng lịch sử của chính mình khi hành động đã có thể cho người đọc hiểu.

## Dấu hiệu dàn ý đang quá kỹ thuật

FAIL hoặc REVISE nếu nhiều arc liên tiếp:

- tiêu tốn phần lớn chữ cho `bottleneck / residency / capability / điều kiện / quyền truy cập / cơ chế`;
- cao trào được mô tả bằng “đủ điều kiện nên hoàn tất” thay vì một biến cố đáng xem;
- worldbuilding được kể bằng thiết chế, thuật ngữ và phân loại nhiều hơn bằng người / cảnh / xung đột;
- mystery bị giải thành sơ đồ trước khi người đọc có thời gian kinh ngạc;
- mỗi power beat phải giải tại sao đúng thay vì cho thấy nó đẹp, đáng sợ hoặc có giá;
- độc giả cần nhớ quá nhiều danh từ mới chỉ để hiểu ai đang đánh ai và vì sao.

## Câu khóa

> **Canon cần biết vì sao. Độc giả thường chỉ cần thấy chuyện gì xảy ra, nó lớn đến đâu, và nó làm nhân vật đổi thế nào.**

## Mythic ensemble / faction-scale scene

Một cảnh có nhiều đại nhân vật không được biến thành cuộc roll-call.

Mỗi người/phe chỉ cần bốn tín hiệu rõ:

- họ muốn gì **ngay bây giờ**;
- họ mang lịch sử gì vào phòng/chiến trường;
- hình ảnh nào khiến họ không lẫn với người khác;
- sự có mặt của họ buộc ai phải đổi lựa chọn.

Nếu phải dùng quá nhiều tên cảnh giới để phân biệt họ, characterization đang yếu.

## “System” phải được chuyển thành trải nghiệm

Nếu canon có một hệ thống rất trừu tượng như Thiên Đạo, Giới Quy, đại thế, nhân quả hoặc quyền thế giới:

- author notes có thể mô tả nó như cơ chế;
- prose phải tìm cách biến nó thành **trải nghiệm cảm được**.

Ví dụ:
- trời im;
- lời thề bị trả giá;
- đường vốn mở bỗng khép;
- một người nhận ra mọi lựa chọn đều dẫn về cùng một cái chết;
- một đại năng làm điều “không thể” và cả thế giới phản ứng.

Không mặc định dùng:
`phát hiện / xác thực / cấp quyền / khóa / mở / registry / protocol / threshold`
để kể các lực siêu hình.

## Case study bắt buộc khi làm Hồng Hoang / Thiên Đình

Khi task có mythic ensemble, Thiên Đình, Thiên Đạo, trial nhiều tầng hoặc nhiều đại nhân vật cùng vào một cục, đọc:

`case-study-nezha-wushuang-lianhuo-fentian-story-anatomy.md`

Mục đích không phải sao chép plot, mà học:

- emotional engine nhỏ trong world-scale conflict;
- escalation mà mục tiêu vẫn dễ hiểu;
- irreversible choice;
- poster-image spectacle;
- ally entry bằng lịch sử riêng;
- institution through consequence;
- law through character choice.
