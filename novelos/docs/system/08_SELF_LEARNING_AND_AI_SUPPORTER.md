# Tự học hệ thống và AI supporter

Tài liệu này mô tả luồng học hỏi hệ thống từ phản hồi chỉnh sửa AI theo project, quyền lựa chọn của tác giả, ranh giới dữ liệu và trạng thái triển khai. Đây là tài liệu chức năng; nếu mô tả khác code/migration thì source hiện hành là chuẩn.

## Mục tiêu và phạm vi

NovelOS hiện có một luồng **tổng hợp kỹ năng viết dùng chung** từ trải nghiệm chỉnh sửa AI do tác giả yêu cầu. Đây không phải huấn luyện foundation model, fine-tuning mô hình, cũng không phải quét và đưa toàn bộ bản thảo vào dữ liệu học. Tùy chọn được gọi là “Sử dụng dữ liệu truyện của bạn để tăng cường khả năng cho AI supporter” và được lưu ở cấp project cloud.

Tùy chọn chỉ điều khiển việc thu thập và sử dụng correction experience trong pipeline học hệ thống. Nó không thay đổi cách các yêu cầu AI thông thường trong project được gửi tới nhà cung cấp do tác giả cấu hình; cũng không thay đổi đồng bộ bản thảo Local/Cloud/GitHub.

## Luồng hiện có và vị trí chặn opt-out

```mermaid
flowchart LR
  A[Tác giả yêu cầu AI chỉnh sửa] --> B[Correction experience ở local outbox]
  B --> C[POST capture tới API NovelOS]
  C --> D{Project cho phép học?}
  D -- Không --> E[Trả skipped, không ghi dữ liệu cloud]
  D -- Có --> F[story_correction_experiences]
  F --> G[Admin xem evidence đủ điều kiện]
  G --> H[Admin chọn evidence, tạo synthesis run]
  H --> I{Consent còn bật?}
  I -- Không --> J[RPC từ chối hoặc lần đọc evidence loại project]
  I -- Có --> K[AI synthesis theo provider/mode của run]
  K --> L[skill_synthesis_proposals]
  L --> M[Review admin hoặc quyền AI_ALLOWED theo run]
  M --> N[Phiên bản system skill dùng chung]
```

### Capture

1. Tác giả gọi tính năng AI chỉnh sửa trong Authoring. App ghi một correction experience vào `.novelos/state/learning/correction-experience-outbox.json` của workspace local để hỗ trợ đồng bộ lại.
2. Khi đồng bộ, web gửi `POST /api/v1/projects/:projectId/correction-experiences/capture`. API xác thực tác giả, tự resolve project theo chủ sở hữu, rồi đọc `projects.ai_supporter_learning_enabled` từ database.
3. Nếu đã tắt, API trả `skipped: true` với `reason: AUTHOR_OPTED_OUT`, không ghi vào bảng học. Ghi dữ liệu dùng RPC có khóa project trong transaction để serialize với thao tác đổi consent; thao tác tắt chỉ có hiệu lực sau capture đã khóa trước đó hoàn tất. Client coi response thành công là đã xử lý và acknowledge bản ghi khỏi hàng đợi.
4. Nếu đang bật, API lưu dữ liệu tối thiểu phục vụ pipeline hiện hành vào `story_correction_experiences`: prompt của tác giả, loại tác vụ/tài liệu, provider/model, phân tích lỗi/lesson, các thay đổi before/after/reason, trạng thái capture và metadata project/author.

### Khám phá và tổng hợp

- Các endpoint admin là nơi duy nhất đọc raw correction experiences. Danh sách và chi tiết chỉ trả evidence thuộc project đang bật.
- Chỉ bản ghi `CAPTURED` được chọn làm evidence synthesis. `PENDING`, `MISSING`, `INVALID` và `AI_FAILED` vẫn có thể xem để chẩn đoán nhưng không được đóng băng vào run hay gửi cho AI provider. RPC kiểm tra trạng thái này cùng với admin hợp lệ và consent project tại thời điểm tạo run.
- Trước khi gọi AI synthesis, API đọc lại danh sách evidence chỉ từ project đang bật. Nếu không còn evidence đủ điều kiện thì run thất bại an toàn, không gọi nhà cung cấp AI.
- AI synthesis nhận prompt/analysis/change set và skills đang hoạt động trong context. Provider/model/mode theo tùy chọn synthesis admin; payload này không giống với dữ liệu bản thảo được đồng bộ thông thường.
- Kết quả là proposal trong `skill_synthesis_proposals`. Chính sách `MANUAL` chờ admin review; `AI_ALLOWED` thể hiện admin đã cấp quyền AI trong phạm vi một run và có thể tự động approve/publish các proposal được khuyến nghị. Tác giả không có quyền approve qua luồng này.
- Trước khi lưu proposal sau lần tổng hợp và trước mỗi thao tác approve/publish, backend kiểm tra lại project của evidence vẫn đang bật. Draft có evidence từ project đã tắt không thể được approve/publish sau đó.
- Skill đã phát hành là tri thức dùng chung. Tắt consent không tự đảo ngược, xóa hay phiên bản hóa lại các skill đã phát hành.

## Tùy chọn và hành vi sản phẩm

| Thuộc tính | Hành vi |
| --- | --- |
| Phạm vi | Một project cloud, không phải toàn tài khoản và không điều khiển project khác |
| Mặc định | Bật cho project hiện có và project mới (`NOT NULL DEFAULT true`) theo yêu cầu sản phẩm |
| Chủ thể | Owner của project xem và đổi tùy chọn; API không nhận project owner từ payload |
| Tắt | Không tạo correction experience cloud mới; admin không thể xem/đưa evidence của project vào run mới |
| Hàng đợi local | Khi tắt từ màn hình Cài đặt, app cố gắng xóa correction experience chưa đồng bộ của workspace đang mở; API vẫn là chốt bắt buộc nếu client/queue cũ gửi dữ liệu |
| Bật lại | Cho phép capture và học mới trở lại. Evidence cloud đã tồn tại trước lúc tắt có thể đủ điều kiện lại khi bật lại; không xóa lịch sử khi opt-out |
| Yêu cầu AI thường | Không bị tắt theo tùy chọn này |
| Dữ liệu đã phát hành/đã xử lý | Không bị thu hồi tự động; xem “Giới hạn và phần chưa triển khai” |

Giao diện tùy chọn nằm ở **Dự án → Cài đặt vận hành** khi project local đã liên kết cloud. Giá trị được đọc/ghi qua API, không ghi vào `.novelos/config/novel-os.json`, do đây là quyền sử dụng dữ liệu cloud chứ không phải thiết lập runtime local.

## Dữ liệu, quyền truy cập và bảo vệ

### Dữ liệu có thể được xử lý

- Tác giả đã yêu cầu AI làm gì (`author_prompt`).
- Phần chỉnh sửa before/after và lý do (nếu client ghi nhận được).
- Tóm tắt, nhóm lỗi và lesson do workflow tạo.
- Loại tác vụ/tài liệu, tham chiếu nguồn, provider/model, trạng thái, thời điểm, project ID và author user ID.
- Trong synthesis run, evidence nêu trên và system skill đang hoạt động có thể được gửi cho provider được chọn cho lần tổng hợp.

Pipeline này không lưu toàn bộ project files qua bảng correction experience, nhưng before/after và prompt có thể chứa trích đoạn nội dung truyện. Cần coi chúng là dữ liệu riêng tư/nhạy cảm của project.

### Quyền và lưu trữ

- Bảng evidence và các bảng synthesis bật RLS; revoke quyền `anon`/`authenticated`; backend dùng service role. Không có API author để liệt kê raw evidence.
- Capture xác định tác giả/project bằng session và quyền sở hữu ở server, không tin `authorUserId`/`projectId` gửi từ payload.
- Admin endpoints yêu cầu role admin; opt-out được lọc ở API và kiểm tra lại trong database RPC trước khi đóng băng evidence.
- `story_correction_experiences.project_id` có `ON DELETE CASCADE`; xóa project sẽ cascade bản correction experience. Skill/proposal đã tạo là dữ liệu tách biệt và không bị consent tự xóa.
- Provider của lần AI synthesis nhận nội dung evidence theo run. Consent không thay thế điều khoản/retention controls của provider; cần kiểm tra cấu hình và chính sách provider của từng lần chạy.

## Trạng thái triển khai

| Phần | Trạng thái |
| --- | --- |
| Correction capture vào local outbox và cloud DB | Đã có; có opt-out server gate qua migration `060_project_ai_supporter_learning_consent.sql` |
| Mặc định enabled cho project hiện có/mới | Được migration đặt true |
| API owner GET/PUT preference | Được triển khai trong `AiSupporterLearningController`/`AiSupporterLearningService` |
| UI bilingual tại settings project cloud | Được triển khai; lưu ngay khi đổi, có loading/error state |
| Không ghi khi project tắt | Được bảo vệ trong `CorrectionExperiencesService.capture` |
| Ẩn evidence khỏi admin list/detail khi project tắt | Được lọc trong `AdminCorrectionLearningDataAccess` |
| Chỉ cho phép evidence `CAPTURED` đi vào synthesis | Được chặn ở UI, data access và RPC database từ migration `062_correction_learning_captured_evidence_only.sql` |
| Chặn tạo synthesis run khi bất kỳ project nguồn đã tắt | Được kiểm tra trong RPC `create_skill_synthesis_run` được thay thế ở migration 060 |
| Kiểm tra lại trước khi gửi evidence tới AI provider | Được lọc khi đọc run evidence; không gọi AI nếu rỗng |
| Chặn lưu/approve proposal nếu consent đổi giữa synthesis và review | Có kiểm tra trước lưu proposal và trước review/auto-approve; request provider đã bắt đầu không thể thu hồi |
| Xóa local outbox pending khi chủ project tắt từ settings | Best-effort ở workspace local đang mở; server vẫn từ chối nếu request tới sau đó |
| Thu hồi nội dung đã gửi trong AI run đang chạy | Chưa có cơ chế thu hồi request đã gửi tới provider |

## Giới hạn và phần chưa triển khai

1. **Không xóa lịch sử cloud khi opt-out.** Evidence đã lưu vẫn còn trong database nhưng bị ẩn và không được dùng khi tắt. Khi bật lại, các evidence cũ đó có thể đủ điều kiện cho admin list/run. Cần chính sách retention/xóa rõ ràng nếu opt-out phải có nghĩa là xóa.
2. **Không thu hồi derived artifacts.** Proposal, skill đã publish hoặc output provider đã nhận trước lúc tắt không tự bị xóa, đảo ngược hay tái tạo. Cần lineage từ skill version về evidence, impact analysis và workflow thu hồi/retrain.
3. **Không dừng được request AI đang chạy.** Nếu opt-out xảy ra sau khi evidence đã được đọc và gửi cho provider, request đang chạy không thể được rút lại. Kiểm tra lại ở server giảm cửa sổ race nhưng không phải giao dịch atomic xuyên suốt lời gọi mạng.
4. **Thiết bị/offline chưa có consent epoch.** Khi tắt, UI cố dọn hàng đợi local hiện có. Tuy vậy, offline client hoặc queue cũ có thể chưa biết thay đổi; server gate bỏ qua nếu project vẫn tắt lúc upload. Việc giữ consent version trên từng local record để bảo đảm dữ liệu tạo trong giai đoạn off không upload sau khi bật lại chưa được triển khai.
5. **Thiếu trang quản lý lịch sử consent/data.** Database hiện lưu trạng thái và thời điểm đổi gần nhất, chưa có nhật ký lịch sử consent, actor, lý do hay export/audit cho tác giả.
6. **Thiếu retention và deletion controls cho admin learning data.** Chưa có lịch giữ/xóa raw evidence, xóa theo author/project theo yêu cầu riêng, hoặc báo cáo bản ghi đã bị loại khỏi pipeline.
7. **Chưa có thống kê/preview cho tác giả.** Tác giả chưa xem được số lượng correction experience lưu, project nào đã được dùng vào run nào, hay danh sách skill có lineage tới project của mình.
8. **Thông báo consent cần hoàn thiện trước public rollout.** Cần rà soát Privacy/Terms/support copy để nêu loại dữ liệu, admin access, provider disclosure, retention và quy trình quyền riêng tư đúng với môi trường triển khai.

Các điểm này là giới hạn hiện tại, không phải cam kết rằng opt-out xóa dữ liệu hay rút nội dung đã xử lý. Trước public launch, cần chốt ý nghĩa pháp lý/sản phẩm của opt-out và retention với chính sách Privacy/Terms.

## Source of truth

- Migration consent và RPC: [`060_project_ai_supporter_learning_consent.sql`](../../server/database/migrations/060_project_ai_supporter_learning_consent.sql)
- Chốt trạng thái evidence synthesis: [`062_correction_learning_captured_evidence_only.sql`](../../server/database/migrations/062_correction_learning_captured_evidence_only.sql)
- Capture API: `server/src/modules/story-workflow/correction-experiences.controller.ts`, `correction-experiences.service.ts`
- Preference API/data: `server/src/modules/story-workflow/ai-supporter-learning.*` và `infrastructure/data-access/ai-supporter-learning.data-access.ts`
- Admin evidence/synthesis: `server/src/modules/admin/admin-correction-learning.service.ts`, `admin-correction-synthesis.service.ts`, `infrastructure/data-access/admin-correction-learning.data-access.ts`
- Local outbox: `web/src/modules/authoring/infrastructure/correction-experience-outbox.server.ts`
- Project setting UI/API: `web/src/modules/studio/presentation/components/AiSupporterLearningPreference.tsx`, `web/src/modules/studio/api/ai-supporter-learning.api.ts`
