# NovelOS — Core concepts

> Tài liệu nội bộ. Các khái niệm dưới đây mô tả architecture hiện tại và ranh giới authority cần giữ khi phát triển NovelOS.

## Source of truth

Project filesystem là nguồn sự thật của story world và manuscript. Canon, character/world source, outline/chapter source, prose CURRENT và project writing profile sống ở source owner tương ứng. `.novelos/` không được trở thành canon thứ hai.

## Runtime projection

`.novelos/` chứa index, cache, task artifact, narrative state, snapshot, writing memory và projection có thể tái dựng. Projection được dùng để tăng tốc retrieval, continuity và diagnostics. Khi projection mâu thuẫn source owner, source thắng và runtime phải sync/rebuild/rebase.

## Knowledge version và freshness

Story knowledge được materialize thành `knowledgeVersion`. Context Package giữ version và source hashes đã dùng. Nếu owner source bên ngoài changed files đổi sau khi prepare, settlement phải coi context là stale thay vì âm thầm ghi kết quả dựa trên hiểu biết cũ.

## Unified Story Graph

Story Graph là semantic projection thống nhất cho entity, outline node, chapter node, source ownership và relation cần thiết. Nó không thay filesystem source. Graph envelope giúp Context Compiler chọn đúng owner evidence và kiểm chapter-node usage.

## Authority

Thứ tự chung:

`author instruction → project canon/source owner → project writing profile/override → global NovelOS skill → external reference`

Idea/source-pattern/craft reference là candidate, không tự ADOPT thành canon. Writing Intelligence có quyền về cách viết nhưng không được ghi đè sự thật truyện.

## Context Package

Context Package là working set hữu hạn dựng theo task. Nó gồm intent, rule stack, selected source sections, graph envelope, narrative continuity, recent prose, writing memory và provenance cần thiết. Mục tiêu là đủ context để làm task đúng, không mở tràn repo.

## Task profile

Mỗi loại task có retrieval profile khác nhau: viết chương, revise prose, sửa outline, chapter list, canon, character, audit, research, skill update… Profile điều khiển category, floor/cap và context budget; không phải business permission.

## Planning aids

Blueprint, L1/L2/L3, outline, chapter list/card, Scene/Beat là các lớp tăng độ phân giải. Chúng hỗ trợ coherence và regeneration nhưng không cấp quyền cho tác giả được/không được viết. Khi AI tạo chúng, provenance và owner contract vẫn bắt buộc.

## Narrative current state

Narrative state là projection continuity sau các chapter đã settle. Nó theo dõi `lastCompletedChapter`, state patch và version/freshness. Trạng thái này phục vụ task tiếp theo; nó không được dùng để phủ nhận prose/source CURRENT.

## Temporal fact

Fact là claim có subject + predicate + value/timing và có hiệu lực theo chapter. Khi fact mới cùng subject/predicate được settle, fact cũ có thể được đóng `validUntilChapter`.

Extension bù khoảng trống hiện tại: AI nên đính kèm evidence/provenance khi fact được trích từ prose. Evidence giúp trả lời “NovelOS tin điều này vì đâu?”. Nó không biến model confidence thành authority và không bắt buộc backfill lịch sử.

## Hook và narrative debt

Hook là continuity primitive hiện có cho câu hỏi/lời hứa đang mở và trạng thái resolve. **Narrative debt** là góc nhìn diagnostic rộng hơn: một nghĩa vụ kể chuyện có thể là foreshadowing, character promise, relationship tension, subplot dormancy, setup/payoff hoặc world question.

NovelOS hiện coi narrative debt là editorial diagnostic dựa trên primitive sẵn có, không tạo một truth store cạnh Hook/Story Graph. Không có quota payoff cứng và debt không được khóa Writer.

## Settlement

Settlement là điểm hợp nhất có kiểm soát sau một task AI. Nó xác minh context freshness, changed files, graph usage và rewrite semantics; ghi task/writing memory; apply narrative delta; rebuild projection; snapshot state. Đây là nơi NovelOS chuyển output task thành runtime knowledge, thay vì để model ghi truth trực tiếp.

## Chapter node usage

Chapter card/graph envelope chỉ là candidate. Sau khi viết, `narrative.nodeUsage` phải phản ánh node thực sự dùng trong prose. Candidate ref không xuất hiện/không được dùng phải bị prune, tránh graph tự xác nhận kế hoạch như sự kiện đã xảy ra.

## Snapshot, rewind và continuity rewrite

Mỗi chapter được hỗ trợ pre/post narrative snapshot. Prose-only revise không đổi continuity. Continuity rewrite phải rewind về snapshot trước chapter, apply lại state của chapter và invalidate downstream trong transaction. Cơ chế này bảo vệ lịch sử khỏi patch ngầm.

## Writing Intelligence

Writing skill, project voice/profile, accepted/rejected patterns và writing feedback hỗ trợ craft. Writing memory khác development/task memory: một bên học cách viết, một bên ghi tiến trình/quyết định kỹ thuật và story task.

## Audit và diagnostics

Semantic/style audit, structure health, stale checks và narrative-debt awareness là tín hiệu hỗ trợ tác giả. Chỉ lỗi technical/data-safety có thể trở thành hard blocker. Craft/readiness signal không được biến thành permission system.

## Raw, Draft và Ready

`manuscript/raw/` có thể chứa output segment do AI tạo. `manuscript/drafts/` là working draft. `manuscript/ready/` là snapshot xuất bản. Việc Ready/approve điều khiển version/publishing projection, không khóa khả năng tiếp tục viết hoặc sửa.

## Local + Cloud

NovelOS giữ authoring filesystem-first và hỗ trợ cloud/runtime server cho account, publishing và product capabilities. Sync phải chủ động và có boundary rõ; cloud không được âm thầm trở thành owner của story source khi kiến trúc hiện tại chưa quy định vậy.

## Nguyên tắc mở rộng

Một capability mới chỉ nên thêm khi nó bù thiếu sót có bằng chứng. Nếu nó thay thế source-of-truth, Context Package, Story Graph, settlement, snapshot/rewind hoặc workflow viết hiện tại thì phải được xem là redesign riêng, không được lén đưa vào dưới tên “bổ sung”.
