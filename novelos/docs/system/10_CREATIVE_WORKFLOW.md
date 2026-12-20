# Quy trình sáng tác chuẩn của NovelOS

Tài liệu này là bản đọc nhanh về thứ tự sáng tác, quyền của tác giả, các cổng bắt buộc đối với AI và vòng đời riêng của nội dung chương.

## Nguyên tắc quyền hạn

- Tác giả là chủ thể quyết định và không bị khóa bởi các cổng dành cho AI. Tác giả có thể tự viết, sửa, đồng bộ và tổ chức nội dung theo nhu cầu.
- AI là worker có kiểm soát. Outline/canon do AI đề xuất đi qua validation và review; nội dung chương RAW được lưu trực tiếp với kiểm tra identity, quyền và freshness.
- Tác giả có thể cấp quyền approve cho AI trong đúng phiên hội thoại/phạm vi được cấp. Quyền này chỉ cho phép AI thực hiện thao tác approve thay tác giả; nó không bỏ qua validation, không cho phép nhảy level và không biến proposal chưa duyệt thành dữ liệu đầu vào hợp lệ.
- Không có quyền được suy diễn ngầm. Hết phiên, bị thu hồi hoặc sai review ID thì AI phải dừng ở trạng thái chờ duyệt.

## Luồng dàn ý

```text
Ý tưởng / canon đã đọc
        ↓
Tạo node dàn ý L1 → validate → proposal → approve
        ↓
Tạo node dàn ý L2 mới, refinesFrom node L1 APPROVED → validate → approve
        ↓
L3 mới → approve → ... → LN mới (N ≤ 7)
        ↓
Đánh giá đủ chi tiết để chapterize
        ↓
CHAPTER_OUTLINE / danh sách chương
```

Các bất biến của luồng AI:

1. Mỗi semantic level là một node/owner dàn ý riêng. Đổi `resolutionLevel` không phải sửa cùng node.
2. L(k) chỉ được tinh chỉnh node L(k-1) đang là current và `APPROVED`.
3. Không được dùng proposal `PENDING_REVIEW`, `STALE`, `REJECTED` hoặc `SUPERSEDED` làm cha.
4. Không được nhảy cấp, ví dụ L2 sang L7.
5. `ARC_OUTLINE` giữ cấu trúc truyện rộng; node dạng chương (`chapter`, `CH01`, `chapterNumber`...) thuộc `CHAPTER_OUTLINE`, không được thay thế arc outline.
   Chapter map do AI tạo bình thường phải ở cấp sâu hơn arc CURRENT đã duyệt và lưu `sourceOutlineVersionId` chính xác của arc đó. **Ngoại lệ duy nhất là ARC L7:** vì L7 là trần semantic, `CHAPTER_OUTLINE` được giữ ở L7 như một lớp packaging và phải `refinesFrom` trực tiếp các unit L7 của đúng `sourceOutlineVersionId`; tuyệt đối không tạo L8. Nếu arc đổi trước lúc duyệt thì AI phải lập lại map trên CURRENT mới.
6. `parentId` chỉ biểu diễn cây trong cùng tài liệu. Quan hệ giữa các level phải dùng `refinesFrom` với đúng owner, stable ID và version cha.
7. Dàn ý không dùng mô hình ba nhánh Raw/Approved/Public. Dàn ý dùng proposal/review/current theo từng node.
8. **Tách quan hệ cha–con khỏi phạm vi nguồn:** `refinesFrom` chỉ khóa node cha L(n) CURRENT/APPROVED, **không giới hạn** `references[]` của L(n+1) vào những canon/tài nguyên L(n) đã liên kết. L(n+1) phải đọc nguồn cha để giữ nhân quả rồi tự tìm và liên kết thêm canon, nhân vật, thế lực, địa điểm, công pháp, motif, idea, skill mới thực sự được vận dụng ở độ phân giải sâu hơn. Không sao chép trọn liên kết cha, không tự nâng idea/motif thành canon.
9. **Kiểm tra theo độ phân giải:** L1 chỉ cần nguồn định hướng đại cục và những khóa canon/tài nguyên thực sự dùng ở L1; không đánh giá L1 thiếu vì các node L2 sẽ cần thêm hồ sơ chi tiết. Tương tự với Lk/L(k+1). Mọi liên kết thực sự khai báo vẫn phải đối chiếu owner CURRENT và cạnh Graph sau duyệt.

Khi có quyền approve được tác giả cấp, AI có thể thực hiện chuỗi `tạo Lk → validate → approve Lk → đọc lại current → tạo L(k+1)`. Nếu approve thất bại hoặc quyền không còn hiệu lực, AI phải dừng; không được tiếp tục bằng dữ liệu tạm.

## Luồng chi tiết chương

Nội dung của một chapter owner có ba nhánh độc lập:

```text
AI lưu RAW ── tác giả tạo/sửa EDIT v1, v2, ... ── tác giả chọn EDIT ──▶ PUBLIC snapshot
                 Save Edit giữ nguyên ID               publish/activate đổi bản đọc
```

- `RAW` là bản thảo AI quản lý. `createChapterDraft` và revision chương lưu trực tiếp vào Cloud, thêm RAW revision, không tạo phiếu `PENDING_REVIEW`. Việc này không đổi EDIT hoặc PUBLIC, nhưng phải tự chọn RAW mới làm Active trong editor sau khi lưu thành công.
- `EDIT` là phiên bản tác giả quản lý. Có thể tạo từ RAW hiện tại hoặc một EDIT trước đó. `base_version_id` lưu nguồn. Save sửa đúng EDIT với `updated_at` guard; Create New Version tạo một EDIT khác và giữ lịch sử cũ.
- `PUBLIC` là snapshot bất biến của EDIT do tác giả chọn. Tác giả có thể publish EDIT cũ dù có EDIT mới hơn, hoặc kích hoạt lại PUBLIC cũ. `current_public_version_id` chỉ đúng một bản đang đọc; bảng `chapters` của reader được cập nhật cùng giao dịch.
- **Nguồn chương của AI agent:** đọc đúng CHAPTER document owner theo thứ tự **editor Active → current reader Public → RAW có `version_number` cao nhất**. `listStoryChapters` chỉ là chỉ mục owner: dùng `documentId`/`id` và `chapterNumber`, không dùng `version`/`status` để chọn chính văn. Gọi `getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)` để server chọn version trong nhóm của owner; xác minh version ID và `baseVersionId`, giữ nguyên version qua mọi trang. Không chọn EDIT/APPROVED mới nhất theo số. RAW mới luôn là version tiếp theo và trở thành Active trong editor sau khi lưu. Người đọc chỉ nhận current Public.
- Nếu snapshot World State đã chốt không khớp nguồn chương Active/Public/RAW đã chọn, `prepareStoryContext.provisionalWorldState` dùng đoạn checkpoint đã chốt có version nguồn khớp làm mốc, rồi gộp world delta của các chương tiếp theo trong bộ nhớ. Kết quả trả trạng thái nhân vật, biến cố và version nguồn. Thiếu chapter hoặc delta sau mốc thì trả chương đầu tiên bị thiếu; kết quả tạm không ghi đè World State đã chốt.
- `settleChapterWorldState` chốt theo **cùng nguồn AI agent**: editor Active, nếu không có thì current Public, nếu cả hai vắng thì RAW mới nhất. Server từ chối settle một version khác nguồn đó (`STALE_PROPOSAL`). Đổi Active hoặc lưu RAW mới làm checkpoint cũ không còn khớp version và cần chốt lại từ prose của bản mới. PUBLIC chỉ quyết định bản cho người đọc, không phải nguồn settle.
- `APPROVED` và author `WORKING` cũ được giữ nguyên để chuyển đổi tương thích và có thể làm nguồn tạo EDIT. Phiếu review cũ vẫn tra cứu được. Không tự chuyển RAW thành PUBLIC.
- Local Workspace vẫn có quy trình Raw/Draft/Ready/Active riêng; sync Local ↔ Cloud là hành động chủ động của tác giả.

Với chương dài, AI đọc toàn bộ nguồn đã chọn qua `getStoryDocument(contentOffset=0)`, theo `nextContentOffset` đến hết và kiểm tra version ID giữa các trang. `prepareStoryContext.previousChapterSource` trả `sourceBranch`, version ID và cờ provisional; `chapterBranch: CURRENT` là tham số API để lấy nguồn sáng tác đã chọn.

### Sai lệch đã rà soát

| Trước thay đổi | Mô hình đích / xử lý |
| --- | --- |
| RAW tạo review và chờ approve | RPC RAW mới lưu revision trực tiếp, không tạo review |
| APPROVED là cổng trước PUBLIC | EDIT do tác giả quản lý; APPROVED cũ giữ lịch sử tương thích |
| AI chọn sai nguồn sửa chương | Resolver đọc editor Active → current Public → RAW mới nhất từ đúng owner; chapter list không chọn version |
| Settle chỉ nhận PUBLIC/APPROVED | Settle theo cùng nguồn Active → Public → RAW mới nhất |
| Chương RAW-only vắng khỏi ngữ cảnh | Đọc đúng chapter owner và trả version ID, branch, provisional |
| World State chưa settle chặn AI viết chương kế | Gắn continuity provisional và cho phép lưu RAW tiếp |
| Trang đọc và version Cloud cập nhật rời nhau | RPC publish/activate cập nhật PUBLIC pointer và bảng reader trong một giao dịch |

## Viết chương bằng AI

1. Gọi `prepareStoryContext` với chapter ID chính xác. Đọc `previousChapterSource` của N−1 (editor Active → current Public → RAW mới nhất) và đọc đủ các trang bằng `getStoryDocument`; nếu dùng chapter list, chỉ lấy owner ID/chapter number, không lấy version/status từ list. Nếu World State chưa hội tụ tới N−1, gắn continuity `provisional` và trình bày khoảng trống cần rà soát.
2. Dùng chapter map, canon, skill, scene plan và Critic → Reviser khi phù hợp. Quyền tác giả `authorDirection` có thể bỏ qua bước sáng tác; việc bỏ qua phải được ghi nhận, không được khai đã chạy bước chưa chạy.
3. Viết prose, tạo world delta từ chính prose nếu bước đó không bị bỏ qua, rồi lưu RAW trực tiếp. RAW có chapter identity, source version và lineage; không đợi chương trước được approve/public và không tạo review tự động.
4. Settle World State của chương bằng `settleChapterWorldState` trên đúng version nguồn (editor Active → current Public → RAW mới nhất) đã dùng để suy `worldDelta`.
5. Tác giả chọn RAW để tạo EDIT, lưu chỉnh sửa vào EDIT hoặc tạo version EDIT mới. Chỉ tác giả có quyền trong project mới được publish EDIT hoặc đổi ACTIVE PUBLIC. Việc ghi RAW/EDIT không tự publish.
6. Khi Active hoặc PUBLIC thay đổi, rà soát các projection và continuity downstream dựa trên version nguồn. Cảnh báo không tự xóa hoặc stale dàn ý, RAW, EDIT.

Outline và canon tiếp tục dùng proposal/review theo các guard riêng. Quy trình chapter RAW không mượn trạng thái review đó làm bước bắt buộc.

## Khi dữ liệu cũ đã sai

Các guard mới không tự sửa hoặc backfill dữ liệu truyện đang hỏng. Việc phục hồi phải là một tác vụ riêng có xác nhận của tác giả: xác định owner đúng, tạo lại node theo từng level, approve tuần tự, rồi mới vô hiệu hóa dữ liệu sai. Không được âm thầm đổi CURRENT hoặc xóa lịch sử.

## AI Context Integrity khi tối ưu egress và cache

- Tối ưu bandwidth chỉ được loại bỏ **lần truyền dư thừa** (ví dụ chỉ đọc `snapshotId/contentHash` để phát hiện Graph thay đổi). Không được thay thế API ngữ cảnh sáng tác hay API đọc Graph đầy đủ bằng response metadata rút gọn.
- Canon, node/edge Story Graph, outline, chapter, skill và version/lineage liên quan phải tiếp tục truy xuất được qua API MCP/Cloud đúng vai trò. Đọc có phân trang hoặc retrieval theo quan hệ là hợp lệ; không coi một cửa sổ context giới hạn là toàn bộ nguồn dữ liệu.
- Cache 60 giây của giao diện Cloud Studio là tầng hiển thị, không phải nguồn chân lý cho AI. Trước khi viết chương, kiểm tra continuity, đề xuất revision hoặc approve, AI dùng API trực tiếp và version/knowledge/owner hiện hành; không tái sử dụng snapshot UI làm chứng cứ tươi mới.
- Sau khi đổi canon, chapter, skill, outline hoặc Graph CURRENT, lần đọc AI tiếp theo phải nhìn thấy phiên bản mới từ Cloud. Lúc ghi/approve vẫn phải kiểm tra optimistic concurrency / expected base version và từ chối dữ liệu cũ.
- Regression CI bắt buộc bảo vệ hai đường độc lập: **metadata-only sync** để tiết kiệm egress và **full/context/skills/review reads** giữ nguyên khả năng truy xuất, freshness và chống stale writes. Không đoán rằng cached egress của Supabase phải tăng khi React Query cache hoạt động.

## Nơi thực thi

- Service kiểm tra ngữ nghĩa trước khi tạo proposal/raw.
- Database kiểm tra lại lúc approve và giữ ba con trỏ chương độc lập.
- Runtime AI chặn chapterize/viết khi outline được yêu cầu chưa sẵn sàng.
- UI của tác giả chỉ phản ánh các trạng thái và hành động; cổng AI không được dùng để vô hiệu hóa quyền chỉnh sửa trực tiếp của tác giả.

Xem thêm [Writing workflow và skills](04_WRITING_WORKFLOW_AND_SKILLS.md), [Document versioning](05_DOCUMENT_VERSIONING.md) và [MCP OAuth](03_CHATGPT_MCP_OAUTH.md).
