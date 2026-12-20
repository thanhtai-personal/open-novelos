# Settlement Evidence & Narrative Debt Diagnostics

## Mục đích

Bổ sung hai khả năng còn thiếu quanh workflow hiện tại mà **không thêm stage sáng tác mới** và không tạo nguồn sự thật thứ hai:

1. làm fact do AI đề xuất dễ truy ngược bằng evidence/provenance;
2. giúp review/planning nhìn thấy narrative debt như tín hiệu biên tập.

## Evidence-backed fact settlement

Khi task AI tạo `narrative.facts` từ prose/source đã có, ưu tiên mỗi fact có metadata đủ để trả lời “claim này đến từ đâu?”. Shape mở rộng có thể gồm:

```json
{
  "subject": "CHAR-x",
  "predicate": "location",
  "value": "Thiên Kiếm Sơn",
  "evidence": [
    {
      "chapter": 53,
      "sourcePath": "manuscript/drafts/...",
      "excerpt": "đoạn ngắn đủ nhận diện bằng chứng"
    }
  ],
  "confidence": "explicit"
}
```

Rules:

- `evidence` là provenance hỗ trợ audit, không phải canon owner.
- `confidence` nếu dùng chỉ mô tả chất lượng extraction (`explicit`, `strong_inference`, `proposal`), không phải điểm xác suất để model tự thăng canon.
- Fact `proposal` hoặc inference yếu không nên được phát biểu như hard fact chỉ vì model tự tin.
- Không bắt backfill fact lịch sử. Shape cũ vẫn hợp lệ; bổ sung này phải tương thích ngược.
- Không thêm Observer/Reflector agent chỉ để tạo metadata. Evidence được tạo trong bước Delta/settlement hiện có.

## Narrative debt là diagnostic, không phải canon store

Narrative debt là nghĩa vụ kể chuyện còn mở có khả năng ảnh hưởng trải nghiệm nếu bị quên quá lâu. Nó có thể bao gồm:

- foreshadow/setup chưa payoff;
- lời hứa hoặc mục tiêu nhân vật đã được prose/source đặt ra;
- tension quan hệ bị bỏ quên;
- subplot/strand ngủ lâu;
- world question đã được foreground nhưng chưa có biến chuyển;
- progression expectation mà chính truyện đã hứa.

Không tự tạo debt từ mọi chi tiết nhỏ. Một chi tiết chỉ thành debt khi source/prose đã tạo kỳ vọng có nghĩa hoặc tác giả chủ động đánh dấu.

### Khi review/planning

Có thể báo:

- debt nào đang open;
- chương xuất hiện gần nhất;
- evidence/source owner;
- vì sao nó đáng chú ý;
- gợi ý `keep / pay / transform / intentionally defer`.

### Không được làm

- không hardcode “N chương phải payoff”;
- không biến debt thành điều kiện cho Writer;
- không auto-resolve hook/debt chỉ vì chapter mới có nội dung tương tự;
- không tạo `narrative-debt.json` như truth store độc lập khi Hook/Story Graph/source hiện có đã sở hữu thông tin;
- không thay `hookOps`, Story Graph hoặc settlement bằng debt subsystem.

## Reader pull

Debt awareness có thể hỗ trợ reader-pull review, nhưng không được đồng nhất “nhiều debt = hay” hoặc “debt già = lỗi”. Đánh giá phải nhìn payoff, biến chuyển, nhịp và chủ đích của tác giả trong cửa sổ nhiều chương.

## Authority

`author instruction > project canon/source owner > project writing profile/override > global NovelOS skill > external reference`

Nếu diagnostic mâu thuẫn source hoặc ý tác giả, diagnostic phải nhường.
