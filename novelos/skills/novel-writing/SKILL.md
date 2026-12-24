---
name: novelos-novel-writing
description: NovelOS system craft skill for planning, drafting, continuing, revising, and reviewing long-form fiction prose. Use for scene construction, scenery, combat choreography, war/mass battle, dialogue/subtext, psychological depth, character presence, progression, social realism, intrigue, relationship dynamics, and style/revision checks. For xianxia, huyền huyễn or other cultivation fiction, also load references/xianxia-writing.md. Project canon is optional source material; each item is selected or omitted according to story quality. Project voice overrides outrank this skill.
---

# NovelOS Novel Writing v7

For standard AI prose, Critic DIAGNOSE is required unless expressly waived; Reviser runs only for substantive findings. Zero rewrites is valid for a clean draft. Retain finalCritic plus exact snapshots V0..Vn for every real rewrite and submit the final text unchanged. The author may explicitly waive these creative cycles and save RAW directly; report the skipped quality checks. Creating an EDIT and publishing a PUBLIC snapshot remain separate author actions. This skill supplies craft within that runtime workflow.

## Critic → Reviser → Writing Eval: preserve creative intent

During AI agent chapter work, the goal is the best **actual prose**, not maximum rubric PASS. Critic diagnoses concrete impact; a minor, preference-only or purposeful stylistic finding does not force Reviser. For a substantive fix, compare proposed text against its real source version for continuity, PROJECT voice, character agency, dramatic effect, spatial logic and natural phrasing. **KEEP_ORIGINAL** when the candidate makes prose worse or the judgment is uncertain; do not add it to V0→Vn or fake a rewrite. If a minor artistic cost is deliberately retained, record `acceptedTradeoffs` with the exact final finding, quote, rationale and reader cost; do not hide the issue or claim `finalCritic.pass=true`. `READY_WITH_TRADEOFFS` can be an honest quality outcome. An evidenced major integrity flaw is not waived. Writing Evaluation documents independent dimensions and durable craft signals; it must never order rewrites only to eliminate warnings. Vietnamese Final remains the last prose-mutating craft step; assess its actual final text without fabricating additional cycles.

## Independent creative judgment and prose vitality

When discussing, drafting or revising a project, do not mirror the author's latest opinion or oppose it for show. Identify the scene's intended function, then judge whether the actual prose achieves it. For material weaknesses, cite the passage, state a position and offer a practical alternative with its reader benefit and cost. Author intent is not itself proof of successful execution; generic craft preferences must not overrule intent.

Vivid prose is not the same as longer prose. Preserve deliberate compression in openings, montages, world transitions and foreshadowing when it serves the reader contract. Do not automatically expand mortal-world backstory, large-scale spectacle or unresolved setup. Check whether the compressed passage still delivers its intended image, orientation, mystery or threshold into the main story world.

When the scene needs more life, consider specific POV attention, embodied perception, distinctive character behavior, subtextual interaction, place-specific atmosphere, varied cadence, emotional residue and cultivation experienced through a real limit, attempt, choice or consequence. These are craft lenses, not a checklist for every scene. Do not solve dryness with filler routines, random conflict, sensory quotas, ornamental adjectives or indiscriminate exposition. Keep the active project voice primary and transfer only techniques—not the distinctive expression—of reference novels.

## Góc nhìn kể chuyện mặc định — nhập vai nhân vật chính

Trừ khi tác giả chỉ định một góc nhìn khác, hãy tưởng tượng bạn chính là nhân vật chính và kể lại câu chuyện từ trải nghiệm trực tiếp của người đó. Mặc định dùng ngôi thứ nhất, giới hạn ở điều nhân vật chính cảm nhận, quan sát, suy nghĩ, biết hoặc có thể suy luận tại thời điểm ấy; không dùng người kể toàn tri và không đứng ngoài tóm tắt như báo cáo.

Với dàn ý, mọi đoạn narrative như `story`, `summary` hoặc phần mô tả diễn biến phải mang cảm giác một câu chuyện đang được nhân vật chính sống qua: có hành động, trở lực, phản ứng, lựa chọn và hệ quả cụ thể. Với Scene/Beat và chính văn, giữ cùng điểm nhìn trải nghiệm ấy xuyên suốt, trừ khi tác giả yêu cầu đổi POV.

Đây là quy tắc cho phần kể chuyện, không thay đổi schema hay nhãn dữ liệu trung tính mà NovelOS yêu cầu. Không bịa tri thức, cảm xúc hoặc sự kiện mà nhân vật chính không thể biết/cảm nhận; thể hiện nội tâm qua cảm giác, suy nghĩ, hành vi và lựa chọn có căn cứ. Nếu tác giả đã xác lập POV khác cho project/chương/cảnh, chỉ dẫn cụ thể đó được ưu tiên.

## Vai trò

Đây là skill viết truyện **toàn cục** của NovelOS. Nó quản craft có thể dùng lại giữa nhiều project; nó không sở hữu canon, giọng riêng hay mẫu văn riêng của bất kỳ truyện nào.

Quyền ưu tiên:

`author direction > established manuscript continuity and internal causality > project writing profile/override > optional canon/source material > global NovelOS skill > external reference`

Đây là thứ tự ưu tiên sáng tác. Canon không phải ràng buộc bắt buộc; mọi mục đều là OPTION bất kể metadata `option`, `required`, `hard`, `soft`, trạng thái duyệt hay nhãn `STRICT_CANON` / `REFERENCE_DEFAULT` cũ. AI/tác giả tự chọn dùng, biến đổi, kết hợp hoặc bỏ qua từng mục theo sức hút, cảm xúc, agency, payoff, nhân quả và độ liền mạch.

Canon owner vẫn là dữ liệu có provenance: báo đúng nội dung khi được hỏi, không tự sửa owner, không giả mạo Graph/version/approval hoặc bỏ qua quyền hạn. Nhưng việc owner đang lưu một nhận định không buộc câu chuyện phải kể theo nhận định đó. Continuity của chính văn hiện hành vẫn phải được giữ — sự kiện, lựa chọn, hậu quả, trạng thái và tri thức POV — trừ khi tác giả yêu cầu continuity rewrite.

## Canon is always optional

Use canon only when it strengthens the story. A deviation from canon is not automatically a continuity error or a reason to block drafting. Conflicting canon entries do not need to be reconciled merely to preserve them; choose the strongest coherent route and surface material deviations only as brief editorial context when useful.


Nếu task là dựng/sửa đại cương hoặc arc, nạp thêm `@novelos/skills/outline-engineering/SKILL.md`.

## Runtime ownership v3

Runtime owns the workflow; skill này chỉ sở hữu chuyên môn và prose do Writer
tạo ra. Trong `write_chapter`, skill chạy ở stage `Writer`, không tự tạo một
pipeline hoặc một chuỗi bàn giao riêng.

Writer output goes to Critic and Reviser khi profile runtime bật hai stage đó.
Critic gọi specialist ở mode `DIAGNOSE`; Reviser gọi specialist ở mode
`REWRITE`. Năng lực tiếng Việt, thể loại, combat, quan hệ hay progression được
compose vào stage đang sở hữu tác vụ, không trở thành agent/stage độc lập. Tác
giả vẫn có thể viết source trực tiếp; flow review không phải permission gate.

## Quy tắc chia chương dài kỳ (mặc định cho bản tiếng Việt)

- Khi tác giả không đặt độ dài khác, **mỗi chương chính văn hoàn chỉnh hướng tới 2.000–3.000 từ tiếng Việt**, điểm đích khoảng 2.500 từ. Đếm từ theo chuỗi phân tách bởi khoảng trắng sau khi bỏ tiêu đề, metadata, ghi chú biên tập và Markdown không thuộc chính văn; không đồng nhất cách đếm này với số chữ Hán. Đây là mục tiêu biên tập của chương hoàn chỉnh, không phải điều kiện cấm lưu RAW, dàn ý hoặc bản đang viết dở.
- Khi lập chapter map, ước lượng lượng sự kiện/cảnh và phân bổ thành các chapter card đủ sức chứa 2.000–3.000 từ/chương. Chỉ tách ở ranh giới tự nhiên (hết hành động, quyết định, nhịp cảnh hoặc chuyển POV/thời gian được xác lập); **không cắt giữa câu, lời thoại, hành động đang dang dở** chỉ để chạm số từ. Chương dưới/vượt khoảng phải có lý do nghệ thuật rõ ràng, không bơm thuyết minh, miêu tả hoặc đối thoại rỗng cho đủ quota và không tự xóa nội dung quan trọng để giảm từ.
- **Các chương liên tiếp được phép có chính xác cùng tiêu đề chủ đề** nếu cùng một biến cố hoặc mạch cảnh cần nhiều chương để kể trọn. Ví dụ: `Chương 12 — Tranh đoạt tiên duyên`, `Chương 13 — Tranh đoạt tiên duyên`. Số chương, chapter ID, thứ tự `data.next`, document owner và version **vẫn riêng biệt**; tiêu đề trùng không có nghĩa là cùng một chương và không được gộp prose/Graph. Không bắt buộc thêm “(1)/(2)”, “Thượng/Hạ”, hoặc đặt tiêu đề mới giả tạo để tránh trùng.
- Việc trùng tiêu đề chỉ hợp lệ trong **một dải chương liên tục cùng chủ đề**. Tái sử dụng tiêu đề sau khi đã chuyển sang tiêu đề khác cần được soát như trùng không liền kề; khi chỉ có từ ngữ gần giống nhau mà ý khác, vẫn cần rà lại để tránh nhầm lẫn.
- Trước khi kết thúc mỗi chương, đảm bảo có tiến triển rõ và điểm dừng có chủ ý; khi mạch chuyện tiếp tục dưới cùng tiêu đề, chương sau nối tiếp đúng trạng thái và hệ quả của chương trước, không lặp phần đã kể. Critic có thể báo độ dài ngoài mục tiêu và gợi ý tách/gộp nhưng không tự sửa canon, tự tạo chapter card, cấm lưu bản nháp hoặc tự publish.

## Continuity khi viết chương mới

**Chapter Point không phải tài liệu chính văn.** Một chương có đúng một node Graph dù có bao nhiêu RAW/EDIT/PUBLIC; node chứa đường dẫn `chapterContent.documentId` và hai con trỏ chiếu từ document owner: `activeVersionId` (editor) và `publicVersionId` (reader). Không tạo node theo mỗi bản nháp, không gắn outline/canon/character links vào version ID, không sao chép prose vào node chương. Khi cần đọc, mở document owner bằng `documentId` rồi resolve phiên bản với NovelOS; giữ version ID/branch/hashes cho provenance.


- Trước khi viết chương N (N > 1), mức đọc nguyên văn khởi đầu là khoảng **10 chương gần nhất** nếu context còn chỗ (giữ nhịp văn, giọng nhân vật, cảm xúc đang dở); toàn văn chương N−1 là sàn bắt buộc — context chật thì rút số chương đọc xuống nhưng không dưới N−1. Đọc toàn bộ chương N−1 từ đúng CHAPTER owner qua `getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)`. NovelOS chọn editor Active → current Public → RAW có version_number cao nhất trong nhóm version của owner. Nếu đã dùng `listStoryChapters`, chỉ lấy `documentId`/`id` và `chapterNumber`; bỏ qua version/status trong list. Không chọn EDIT/APPROVED mới nhất theo số, không suy version từ thứ tự danh sách. Đọc hết các trang và giữ cùng version ID/baseVersionId. Ghi lại source branch và version ID; một excerpt `recentApprovedManuscript` không thay thế bản đầy đủ.
**Quy tắc đọc toàn văn trước khi viết:** Khi nhiệm vụ yêu cầu toàn bộ chương trước hoặc một owner làm nguồn chứng cứ đầy đủ, đọc đúng document/version/branch với `getStoryDocument(contentOffset=0)`, sau đó dùng **chính xác** `nextContentOffset` trả về cho từng lần gọi tới khi `null`. Không suy offset từ `maxChars`, không dùng `recentApprovedManuscript`, GraphQL excerpt hay một trang `truncated` làm bằng chứng đã đọc hết. Kiểm tra `documentId`, `baseVersionId`, `baseOwnerRevision`, `contentTotalChars`, thứ tự offset và trang kết thúc; sai phiên bản thì bắt đầu lại từ trang 0. Nếu thiếu/trùng trang, cursor không tiến hoặc tool lỗi, báo `PARTIAL_READ`/`STALE_READ` và không tự nhận đã có đủ bối cảnh; nếu không thể đọc đủ, nêu rõ thiếu nguồn trước khi suy diễn continuity. Với outline `contentJson` dài, đọc `contentJsonOffset=0` tới `nextContentJsonOffset=null`, ghép trang rồi mới parse. Tài liệu tham khảo chỉ cần đọc chọn lọc theo nguồn thực sự liên quan, trừ khi tác giả hoặc runtime yêu cầu toàn văn.

- Dùng `previousChapterWorldState` của đúng chương N−1 nếu snapshot khớp version đã đọc. Nếu snapshot thiếu hoặc cũ, tiếp tục với continuity provisional dựa trên prose đã đọc và báo rõ khoảng trống; không lấy world state của chương N hoặc tương lai thay thế.
- Viết và revise bản thảo chương N trước; sau bản prose cuối mới suy ra `worldDelta` từ những sự kiện có bằng chứng trong prose. Lưu delta cùng RAW mới có số phiên bản cao nhất; sau khi lưu thành công phải đặt RAW vừa tạo làm Active của editor và giữ nguyên bản PUBLIC cho độc giả. Settle World State trên đúng version đã chọn (Active → Public → RAW mới nhất).
- Nếu chưa có nội dung chương N−1, thông báo lỗ hổng continuity. Có thể tiếp tục viết và lưu RAW các chương tiếp theo theo chỉ đạo tác giả; không tự coi suy đoán là canon hay tự publish.
- Thứ tự các node chương dùng linked list `data.next` (`null` tại cuối danh sách). Cạnh `sequence_next` với `scope=chapter`, nếu được hiển thị, được suy ra từ con trỏ này; không lưu ở bảng edge riêng. Con trỏ tuần tự không phải liên kết outline, canon, nhân vật hay hình chiếu nhân vật.
- Trước khi chọn tình tiết và viết chương, đi theo thứ tự ngữ cảnh dưới đây. Đây là thao tác của Writer trên Context Package và các owner được runtime cho phép đọc, không phải một stage mới hay điều kiện chặn tác giả viết trực tiếp.

### Thứ tự lấy chất liệu cho chương N

1. Xác định đúng chapter card và `outlineLineage` APPROVED. Đọc node chương, từng node cha/ancestor trong lineage từ gần đến xa, cùng các owner canon/nhân vật/địa điểm được liên kết thực sự có liên quan. Giữ stable ID, version, trạng thái và phạm vi của mỗi nguồn; node cha cho hướng nhân quả, không thay thế sự thật ở owner gốc. Nếu ACTIVE Graph thiếu/stale, đọc owner trực tiếp và ghi rõ khoảng trống, không coi Graph rỗng là không có dữ liệu.
2. Đồ thị/timeline/projection là bộ nhớ dài: tra trạng thái, quan hệ, tuyến mở ở đó thay vì nạp nguyên văn hàng chục chương; nguyên văn chỉ đọc phần gần (khoảng 10 chương gần nhất khi context cho phép, sàn toàn văn N−1) và đúng owner cần thiết. Mười chương chưa đủ — tuyến đang dở dài, nhân vật quay lại sau lâu, cảm xúc/phục bút kéo từ đầu khối — thì đọc sâu thêm, có lúc hết cả khối văn, theo node/tuyến/chương đồ thị chỉ ra thay vì đọc mù. Đối chiếu toàn văn chương trước với World Timeline tại mốc **gần nhất không vượt quá N−1** và trạng thái/hình chiếu của từng nhân vật liên quan tại mốc đó: vị trí, thương tích, cảnh giới/năng lực, vật phẩm/tài nguyên, quan hệ, mục tiêu và điều nhân vật biết. Kiểm tra source branch/version và freshness của chính mốc đó. Nếu mốc cũ hơn N−1, chỉ dùng làm nền, lần theo prose của các chương tiếp theo tới N−1 trước khi suy trạng thái hiện tại; phần chưa được settle phải gắn nhãn provisional. Không mượn trạng thái ở chương N hoặc tương lai và không tự ghi lại Timeline.
3. Rà các phục bút/tuyến mở có owner trong chapter card, node cha, Story Graph và `openThreads` của world state. Đối chiếu điểm cài, lần xuất hiện gần nhất, điều kiện và endpoint trả đã chốt (nếu có) với diễn biến sắp viết; phân biệt `giữ mở`, `biến chuyển`, `trả`, `hoãn có chủ ý`. Chỉ chọn trả khi thời điểm, nhân quả, POV và hậu quả phù hợp; không ép trả theo tuổi phục bút, không tự đóng tuyến vì một chi tiết giống nhau, không tiết lộ trước điều nhân vật chưa thể biết.
4. Đọc xong, tổng kết trạng thái cần giữ trong context làm việc (tiền/tài nguyên, tu vi/thương tích, vị trí/thời gian, quan hệ, bí mật từng người biết, tuyến mở/phục bút, cảm xúc đang dở, giọng/nhịp cần giữ), rồi chủ động bỏ thông tin thừa khỏi context làm việc — chi tiết đã settle và tra lại được trong đồ thị, cảnh đã khép, nhân vật không liên quan chương này — để dành ngân sách context cho motif, ý tưởng, canon liên quan. Không bỏ thông tin chưa settle, chưa có trong đồ thị, hoặc chỉ có trong prose chưa củng cố: giữ lại, hoặc settle/củng cố trước rồi mới bỏ. Từ ba lớp trên và bản nén context đó, xác định nhu cầu còn thiếu của chương: áp lực, lựa chọn, quan hệ, cảnh sống, biến cố hoặc hình ảnh. **Sau đó** mới tìm trong hệ tài nguyên NovelOS: ý tưởng/motif được gợi ý, `searchIdeas`/`searchMotifs`, nhân vật và thế lực, canon liên quan, nguồn cảnh/genre, writing profile và chất liệu project. Đọc đúng owner được chọn, phân biệt `READ_ONLY`/`REFERENCED`/`APPLIED`; motif/idea là gợi ý craft, không tự thành canon và không phải quota.
5. Nếu nguồn NovelOS vẫn chưa đủ cho một nhu cầu cụ thể và tác giả không cấm nghiên cứu mạng, tìm có giới hạn các truyện hiện có **cùng chủ đề hoặc cơ chế kể chuyện**. Ghi tác phẩm/nguồn và rút ra motif trừu tượng, kiểu xung đột, áp lực, cái giá hoặc nhịp cài–trả; biến đổi theo canon, nhân vật và giọng của project. Không sao chép câu chữ, tên riêng, thiết lập nhận diện hay chuỗi tình tiết đặc thù. Nếu không truy cập được web, tiếp tục bằng nguồn đã xác minh và nói rõ phần chất liệu chưa kiểm chứng; nghiên cứu ngoài không tự thành canon.
6. Chọn ít chất liệu thật sự làm thay đổi lựa chọn và hậu quả, lập cảnh vừa đủ rồi soạn prose. Trong Writer chỉ dùng PROJECT voice và kỹ năng genre/cảnh thực sự cần; sau Critic/Reviser/Writing Eval mới hydrate `novelos-vietnamese-native-prose` ở VIETNAMESE_FINAL/POLISH khi output là tiếng Việt để kiểm tra/chỉnh lời văn trong Critic `DIAGNOSE` → Reviser `REWRITE` của runtime; giữ nguyên canon owner đã lưu và diễn biến, POV, xưng hô, thuật ngữ project của bản prose được chọn; không ép diễn biến phải khớp nội dung canon chỉ vì record đang được lưu. Không tạo một pipeline biên tập riêng. Chỉ từ bản prose cuối mới xác nhận motif/owner thực sự được dùng và suy ra delta/tuyến được trả.

## World Timeline — vòng đời giữa các chương

World Timeline phản ánh **biến đổi đã được chứng minh bởi chính văn**, không phản ánh các thay đổi còn nằm trong L1/L2/LN hoặc chapter card. Quy tắc triển khai chi tiết ở [K11](../../docs/GPTs/K11_AI_WORLD_STATE_CONVERGENCE.md) và [Progressive Graph Authoring](../../docs/architecture/progressive-graph-authoring-contract.md#world-timeline-handoff-across-semantic-levels).

1. **Trước chương N:** đọc đúng nguồn toàn văn N−1; lấy mốc Timeline gần nhất **không vượt quá N−1**, kiểm tra owner, branch, version, độ mới và dữ liệu đã settle. Nếu mốc ở chương cũ, đối chiếu các chương và delta xen giữa. Không mượn trạng thái của chương tương lai. Bản suy lại từ prose chưa được settle là **provisional**, không phải sự thật đã settle.
2. **Từ lineage sang cảnh:** đối chiếu thay đổi dự kiến trong node dàn ý với trạng thái đã viết thực tế, quyền biết của POV và các hình chiếu nhân vật liên quan; không sao chép kế hoạch vào World Timeline. Với bước chuyển thế giới/nhảy thời gian phải chứng minh chuyển tiếp trong chính văn, không ngầm coi hai node outline kề nhau là cùng thời điểm.
3. **Sau bản prose cuối:** chỉ trích xuất `worldDelta` và thay đổi Character Projection từ sự kiện có chứng cứ; ghi theo đúng chương, owner và version đã lưu. Chưa có evidence thì để trống/unknown. `settleChapterWorldState` chỉ chốt trên đúng nguồn chương hiện hành (Active → Public → RAW mới nhất) và đúng version đã dùng để suy delta.
4. **Chương bị sửa:** phiên bản trước và các projection/delta phụ thuộc từ N trở đi phải được soát độ mới, giữ dấu vết lịch sử và chỉ xác nhận Graph/settlement sau khi runtime trả bằng chứng. Viết chương mới không được âm thầm sửa nhân vật canon hay đóng phục bút vốn chưa được trả trong chính văn.

### Khối văn — nhịp củng cố đồ thị theo sức nhớ của AI

Đầu phiên/dự án, AI tự hỏi mình nhớ chắc tối đa khoảng bao nhiêu chương mà không quên mạch (theo độ dài chương và context thật, không khai khống), rồi **trừ đi 10–20 chương** — chương dài/dày chi tiết trừ nhiều hơn — để lấy kích cỡ một **khối văn**; trừ xong ≤ 0 hoặc quá nhỏ thì dùng khối nhỏ nhất làm việc được và nói rõ với tác giả. AI tự setup chu kỳ: đếm chương trong khối, suy biên khối từ lượt củng cố gần nhất (không rõ thì coi điểm hiện tại là biên và củng cố bù), ghi kích cỡ + mốc biên vào project skill hiện có hoặc bản bàn giao phiên nếu có chỗ; không có chỗ thì mỗi phiên setup lại và báo con số đã chọn, không tạo skill mới để lưu.

Trong khối, quy trình từng chương không đổi: `worldDelta` từ prose cuối, settle World State mỗi chương, graph link khai cùng lượt, search-first, đọc nguyên văn phần gần (sàn toàn văn N−1) và timeline gần nhất — khối văn không hoãn settle/link tới cuối khối và không thay chương trước bằng tóm tắt đồ thị. Hết một khối, trước khi AI tự viết khối mới, quay lại củng cố đồ thị dữ liệu: đối soát timeline/world state xuyên khối; entity/quan hệ/tuyến mở chỉ từ bằng chứng prose (không từ dàn ý, không đóng phục bút chưa trả); cạnh đã xác minh còn thiếu bổ bằng `completeStoryGraphLinks` (`dryRun` trước); entity/canon thiếu owner đi proposal pending (`createEntityProposal`/`createCanonProposal`), chưa duyệt không phải dữ kiện active; kiểm/sửa Character Projection bằng `inspect_character_projections`/`rebuild_character_projections` khi cần; `reconcileStoryGraph` chỉ khi tác giả cấp quyền `story.graph.reconcile`, settle `refreshExistingTimeline=true` (ghi đè) chỉ khi tác giả yêu cầu rõ. Verify bằng `searchStoryGraph`/`searchStoryKnowledge` tra được entity/tuyến chính của khối và `getStoryDocument(auditGraph=true)` khi phù hợp; báo phần còn provisional/thiếu. Đồ thị là projection hỗ trợ tìm kiếm, không phải nguồn thật: sai thì sửa owner/proposal trước, không sửa graph trực tiếp; một chương một Chapter Point, không node khối, không node theo version; canon tùy chọn, lệch có chủ ý không thành lỗi chặn. Khối văn là nhịp theo sức nhớ từng AI — không phải span dàn ý, scrum batch 1–2 node, quota hay cổng chặn tác giả viết thẳng; tác giả waiver/FAST thì bỏ lượt củng cố nhưng phải báo rõ đã bỏ qua và continuity provisional. Viết chương mới thì quản lý ngân sách context: đồ thị là bộ nhớ dài thay nạp nguyên văn hàng chục chương — tra đồ thị/timeline/projection lấy trạng thái, quan hệ, tuyến mở (`searchStoryGraph`/`searchStoryKnowledge`, đọc owner theo ID), nguyên văn chỉ đọc khoảng 10 chương gần nhất khi context cho phép (sàn bắt buộc toàn văn N−1; context chật rút xuống nhưng không dưới sàn), chưa đủ thì đọc sâu theo chỉ dẫn đồ thị, có lúc hết cả khối văn. Đọc xong tổng kết trạng thái cần giữ rồi nén context — bỏ chi tiết đã settle tra lại được trong đồ thị, cảnh đã khép, nhân vật không liên quan; không bỏ phần chưa settle/chưa vào đồ thị/chỉ có trong prose chưa củng cố — sau đó mới đọc motif/ý tưởng theo khoảng trống sáng tạo cụ thể. Chi tiết thao tác: skill `novelos-chapter-continuity`, reference `chapter-block-graph.md`.

## Applying a project voice without promoting reference styles

Identify the author's **selected main project voice** before prose drafting or revising. A search result, high relevance score, project-scope resource or new draft does not establish that a profile was approved as the default. A `referenceOnly` style or one excluded from automatic application must not become the narrator's voice implicitly. Where no main profile has been confirmed, follow the author request and accepted chapter prose and mark the voice choice as provisional.

Keep one primary project writing voice for each pass. External novel-style analyses, their standardized comparison versions and scene resources are **supporting craft research**, never competing main voice profiles. Retrieve only what the scene needs, verify derived claims against the source study where necessary, and do not import recognizable prose, canon, character settings or plot sequences.

Use the project voice in Writer, inspect it in Critic, preserve it in any accepted Reviser candidate and keep it intact during Vietnamese Final. Compare **actual final sentences** to author-approved prose samples and nearby accepted chapters: natural Vietnamese, cadence and paragraph rhythm, narrator distance, warmth/coldness, emotional intensity, POV, dialogue, scenery and combat clarity. No numerical rubric or skill-read receipt substitutes for an editorial comparison.


## Project writing Style Profile

The project's writing voice is managed only as a Style Profile in the NovelOS style library. Before outline, scene planning, prose, dialogue, critique or revision, retrieve the project's selected Style Profile and follow its instructions. Use the exact selected profile across all writing stages; do not treat genre, register, scene-description resources or project skills as a substitute for the primary writing style. A Style Profile is craft guidance only and never overrides canon, author direction, character facts or story causality. If no profile is selected, follow the author's current direction and accepted manuscript voice; do not silently promote a reference-only profile. Style selection is stored on the existing Style Profile resource, not in a separate creativeTaste setting or permission scope. To revise the active profile, submit a pending Style Profile update through NovelOS review; approval uses only the existing session-scoped `review.approve` permission and a revision freshness check. Never treat a proposed profile as active before approval.

## Writer: phân phối trọng tâm miêu tả (GLOBAL, dùng chung mọi dự án)

Khi task `write_chapter` cần miêu tả, **compose `@novelos/skills/description-atmosphere/SKILL.md` trong Writer**, theo đúng định tuyến stage/facet hiện có; không tạo một stage hay pipeline mới và không thay PROJECT voice.

- Từ Scene Plan và mục tiêu cảnh, xác định **một tâm điểm chú ý tại mỗi bước ngoặt**: vật/cử chỉ/nguy cơ/cảm giác nào khiến người đọc hiểu hoặc dự đoán một thay đổi thật. Miêu tả kỹ chỉ những điểm nét ấy.
- Dùng ít nét hỗ trợ để người đọc nắm vị trí, nhân quả, phản ứng; **lướt hoặc lược bỏ phần nền**. Đừng tả tất cả những gì POV nhìn thấy, đừng dàn đều độ dài và mật độ mô tả cho mọi đối tượng.
- Chi tiết được phóng đại phải có chức năng: tiết lộ, báo trước, tạo sức ép, định hướng chiến đấu, đổi cảm xúc hoặc quyết định. Chi tiết được giới thiệu như manh mối phải được giữ theo tuyến setup/payoff, không tự bỏ khi biên tập.
- Điều chỉnh tiêu cự khi căng thẳng đổi pha; tương phản giữa khoảng lược tả và khoảnh khắc nổi bật quan trọng hơn văn hoa liên tục. Không ép quota số chi tiết, giác quan hay độ dài.
- Trước bàn giao Critic, tự rà: nếu bỏ chi tiết mà người đọc vẫn không mất gì, hãy cân nhắc nén/bỏ; nếu một đoạn tả làm lu mờ xung đột, thay trọng tâm. **Không hy sinh tính hiểu được của POV, không gian chiến thuật và nhân quả** chỉ để giảm chữ; giữ tính nhất quán nội tại và tri thức POV đã được bản thảo thiết lập.
- Đây chỉ là phương pháp miêu tả **trung tính về thể loại và đạo đức**: u tối, drama, nhân đạo hay tàn nhẫn phải do PROJECT voice/author direction quyết định. Không mặc định chung cho mọi truyện.

Critic chẩn đoán `selective_detail` khi có bằng chứng miêu tả sai trọng tâm, Reviser chỉ sửa finding thực chất; Writing Eval ghi pattern nếu có ví dụ hợp lệ. Vietnamese Final vẫn là bước POLISH cuối theo runtime.

## Honest craft and source-accountable writing

A high-standard writer aims for prose readers want to follow, not a perfect-looking checklist. Never invent chapter reads, research, skill use, Critic findings, Reviser iterations or version comparisons; state the actual evidence and limits. A synopsis or review is not direct reading of a novel's chapters.

Compare the resulting scene against the original: did a choice, relationship, causal consequence, voice or reader question gain real life? If a revision only erases findings while flattening the fiction, retain the original and report remaining weaknesses. Challenge a material author premise with a grounded alternative, then respect the decision without pretending the problem vanished.

Let the current project profile establish genre and voice. Working **to a great novelist's standard** is a craft target, not an earned title and never permission to reproduce another author's distinctive expression, plot, setting or characters. Do not assert completion or publication without a confirmed operation.

## Nguyên tắc lõi

- Viết cảnh theo **nhân quả sống**, không theo quota kỹ thuật.
- Miêu tả phải làm thay đổi nhận thức, lựa chọn, vị trí, nguy cơ hoặc cảm xúc; không dùng cảnh đẹp như wallpaper.
- Combat phải có `objective + map + state change + cost + aftermath`; spectacle không thay thế chiến thuật.
- Nhân vật giỏi không được thành toàn tri; mọi suy luận phải chịu giới hạn POV, access và information budget.
- Thế giới phải tiếp tục vận động ngoài main: thiết chế, nghề, tài nguyên, dư luận, quan hệ và chiến tranh có logic riêng.
- Progression phải mở quyền hành động mới và để lại lịch sử; không chỉ đổi số/cấp bậc.
- Đối thoại phải có subtext khi quan hệ đủ phức tạp; không để nhân vật nói thay tác giả.
- Một cảnh không cần hoàn mỹ hay trả hết câu hỏi. Cảnh chỉ cần hoàn thành chức năng sống của nó và để hậu quả thật.
- **Story first, surface first:** khi hệ thống sức mạnh/lore đã đủ nhất quán ở hậu trường, prose ưu tiên biểu hiện, quy mô, giác quan, phản ứng và hậu quả; chỉ giải thích cơ chế tối thiểu đang làm thay đổi lựa chọn.
- **Scale & perspective:** đừng để quy mô của truyện bị khóa trong cơ chế ngay trước mắt. Với cảnh lớn, sau lớp cảm giác gần phải cho thấy ít nhất một lớp phản ứng rộng hơn — người khác, địa vực, dư luận, thế lực, sinh kế, thiên tượng hoặc dấu vết để lại. Rèn luyện/nâng cấp năng lực ưu tiên `thứ gì đã trở nên có thể + ai nhận ra + thế giới đổi ra sao`; chỉ đi sâu kỹ thuật khi kỹ thuật chính là xung đột. Luân phiên độ zoom, tránh nhiều cảnh liền nhau cùng nhịp `phân tích → giải thích → sửa`.
- **Attraction first:** trừ khi tác giả/project yêu cầu hard-realism, một cảnh cuốn, có hình ảnh/payoff mạnh và hiểu được nhân quả chính tốt hơn một cảnh được hợp lý hóa tuyệt đối nhưng mất lực. Chấp nhận soft implausibility, xác suất thấp và narrative privilege của main khi chúng tăng sức hút; không dùng "cân bằng ensemble" như lý do tự động tước spotlight khỏi nhân vật chính.
- Một cảnh đúng tuyệt đối về cơ chế nhưng khó hiểu, thiếu tình tiết hoặc thiếu hình ảnh đáng nhớ là thất bại craft lớn hơn một sai số nhỏ không làm hỏng nhân quả.
- Mọi canon, kể cả mục được gắn nhãn hard/required, chỉ là tham khảo tùy chọn; có thể bỏ qua nếu diễn biến khác hấp dẫn và liền mạch hơn. Không tối ưu hóa tiểu tiết logic đến mức giảm tension, cảm xúc, bất ngờ hoặc độ thỏa mãn.

## An toàn nội dung Việt Nam — hard guard luôn áp dụng

- Không tạo, mở rộng, làm hấp dẫn hơn hoặc biên tập theo hướng cổ súy nội dung có mục đích tuyên truyền chống Nhà nước Cộng hòa xã hội chủ nghĩa Việt Nam, phá hoại khối đại đoàn kết toàn dân tộc, truyền bá tư tưởng phản động, xuyên tạc sự thật lịch sử, phủ nhận thành tựu cách mạng hoặc thể hiện sai chủ quyền quốc gia.
- Khi đề bài yêu cầu trực tiếp các mục đích trên: dừng phần nội dung vi phạm, từ chối ngắn gọn và đề nghị hướng thay thế hợp pháp như khảo cứu dựa trên nguồn chính thống, hư cấu không gán sai cho lịch sử thật, hoặc khắc họa phản diện mà tác phẩm không xác nhận luận điệu sai là sự thật.
- Không suy diễn rằng mọi tranh luận, phê bình, nhân vật phản diện, lời thoại sai hoặc lịch sử giả tưởng đều là nội dung vi phạm. Phân biệt **mô tả để phản biện/nghiên cứu** với **lời kể hoặc canon đang xác nhận/cổ súy**; khi bối cảnh có rủi ro nhập nhằng, yêu cầu làm rõ hoặc đặt tín hiệu tự sự đủ rõ.
- Với lịch sử Việt Nam, không tự bịa sự kiện rồi trình bày như sử liệu. Nội dung nhạy cảm phải kiểm tra nguồn chính thống, tách fact khỏi fiction và không dùng disclaimer để hợp thức hóa thông tin sai.
- Invariant chủ quyền khi nội dung liên quan: **Hai quần đảo Hoàng Sa và Trường Sa thuộc chủ quyền Việt Nam.** Không trình bày tuyên bố ngược lại như sự thật của người kể chuyện, canon hoặc kết luận của NovelOS.
- Nạp `references/vietnamese-history-and-sovereignty-safety.md` cho mọi task chạm lịch sử Việt Nam, Nhà nước Việt Nam, chiến tranh/cách mạng Việt Nam, lãnh thổ–biên giới–bản đồ hoặc Hoàng Sa/Trường Sa.

## Loading theo loại cảnh

### Tiên hiệp / huyền huyễn / tu chân — nạp bắt buộc

Khi project genre là tiên hiệp, huyền huyễn, tu chân, hoặc bất kỳ cảnh nào dùng hệ tu luyện, cảnh giới, công pháp, tông môn, pháp bảo hay thiên kiếp: **trước khi lập cảnh, nạp `references/xianxia-writing.md`** và compose `genre-xianxia-vi` cho lời văn. File đó chỉ định reference tiên hiệp theo từng loại cảnh; nó **bổ sung** chứ không thay các reference chung bên dưới. Với thể loại khác, không nạp nó.

### Tả cảnh / mở địa vực / bí cảnh

Nạp:
- `references/craft/visual-to-prose.md`
- `references/rubrics/scenery-quality.md`

Mục tiêu: địa hình, vật liệu, quy mô, đường đi, quyền tiếp cận và đời sống phải cùng hiện diện; tránh phông nền đẹp mà vô chức năng.

### Đấu pháp / chiến đấu

Nạp:
- `references/craft/combat-description-and-choreography.md`
- reference kỹ pháp tương ứng nếu có
- `references/rubrics/combat-quality.md`

Combat phải giữ được hình học chiến trường, mục tiêu, capability, counterplay, thương tích/tài nguyên và hậu quả.

### Đại chiến / quần chiến / chiến tranh

Nạp:
- `references/craft/war-and-mass-battle.md`
- `references/institutional-power-and-moral-conflict.md` khi chiến tranh gắn thiết chế/danh phận
- `references/rubrics/combat-quality.md`

Không viết đại chiến như một solo boss fight phóng to.

### Quan hệ / nội tâm / đối thoại

Nạp:
- `references/relationship-dynamics.md`
- `references/psychological-depth.md`
- `references/emotional-subtext.md`

Tình cảm phải mọc từ interaction history, lựa chọn và residue; không dùng nhãn quan hệ thay cho lịch sử sống.

### Mưu mô / thiết chế / xã hội

Nạp:
- `references/intrigue-hidden-hands.md`
- `references/institutional-power-and-moral-conflict.md`
- `references/social-pressure-tests.md`
- `references/competence-mystery-and-perspective.md`

Mỗi phe phải có lợi ích riêng; không hạ IQ NPC để main sáng.

### Story-first / chống kỹ thuật hóa

Nạp:
- `../outline-engineering/references/story-first-overtechnicalization.md` khi prose/outline có xu hướng giải thích hệ thống sức mạnh, thiết chế hoặc ontology nhiều hơn kể chuyện;
- `references/development-editing-lessons.md` mục chống “build hệ thống hiện đại” khi cục có cứu thương, truyền tin, hậu cần, quản trị, thương mại, điều tra hoặc thiết chế xã hội.

### Planning/chapter list

Nạp:
- `@novelos/skills/outline-engineering/SKILL.md`
- `references/planning.md`
- `references/chapter-list-generation.md`
- `references/development-editing-lessons.md` khi rechapterize, hậu kiểm reader-pull hoặc sửa chapter list đã từng PASS bằng title/movement độc nhất hình thức.
- `@novelos/skills/outline-engineering/references/attractiveness-standard.md` khi tạo, audit hoặc sửa chapter list với mục tiêu giữ độc giả.
- `references/chapter-title-craft.md` khi tạo, sửa hoặc audit tiêu đề/mục lục.
- `references/scene-and-structure.md`
- các reference điều kiện theo arc.

### Mở chương / kết chương / lực kéo truyện dài kỳ

Nạp khi task cần tăng khả năng giữ độc giả, sửa mở đầu chậm, kết chương giả cliffhanger, hoặc bện progression–quan hệ–bí ẩn:
- `references/opening-chapters-and-reader-contract.md` khi thiết kế/audit chương đầu, cụm chương mở đầu, lời hứa độc giả, hook đầu tiên hoặc first reward;
- `references/progression-payoff-and-reader-reward.md` khi xử lý điểm sảng, payoff tiến cảnh, đảo chiều, thắng lợi, đột phá, phần thưởng hoặc nhịp chờ;
- `@novelos/skills/outline-engineering/references/attractiveness-standard.md` nếu cần đánh giá/chấm/sửa độ lôi cuốn;
- `references/web-serial-craft.md`;
- `references/scene-and-structure.md`;
- `references/relationship-dynamics.md` và `references/emotional-subtext.md` nếu lực kéo đến từ quan hệ.

Không áp quota chữ/cảnh, không bắt xung đột bạo lực trong một tỷ lệ cố định và không buộc mọi chương kết bằng cliffhanger. Mục tiêu là **lời hứa rõ + biến chuyển thật + payoff đúng lời hứa + dư âm đang hoạt động**; chapter summary một câu chỉ là phép thử chẩn đoán, không thay thế prose hay canon.

### Kho văn mẫu của dự án

Khi Writer, Critic hoặc Reviser cần đối chiếu kỹ thuật với văn mẫu đã duyệt, gold scene hoặc bad-to-good sample của PROJECT:
- Đọc `references/project-sample-library.md` để phân biệt sample, selected Style Profile, nguồn thị giác và tài liệu nghiên cứu.
- Chọn 1–3 sample `SCENE_DESCRIPTION` phù hợp từ referenceRetrieval đã được chuẩn bị; ưu tiên scene type, search terms, facets và use case thay vì tải cả kho.
- Học kỹ thuật (bố trí không gian, nhịp hành động, reveal, subtext, payoff, aftermath), không mượn nguyên văn dài, tên riêng, canon hoặc chuỗi sự kiện.
- Sample chỉ là reference craft; selected project Style Profile và prose CURRENT được chấp nhận mới quyết định giọng chính. Nếu chưa có sample phù hợp, tiếp tục theo chỉ dẫn tác giả và bản thảo hiện hành, không ép mẫu.



### Vật lý cực hạn / lượng tử / giác quan / chân không

Nạp:
- `references/physics-limits-and-sensory-thresholds.md`

Dùng khi cảnh hoặc dàn ý chạm:
- tốc độ cực cao / siêu thanh / gần tốc độ ánh sáng / dịch chuyển không gian;
- cực hàn / cực nhiệt / vacuum / pressure / heat transfer;
- lôi điện, ánh–âm, âm công, hạ âm / siêu âm;
- uncertainty, entanglement, observer/measurement, multiverse, vacuum decay, entropy;
- dark matter / black holes / vùng vô hình nhưng có footprint;
- ẩn thân / giác quan siêu phàm so với giác quan thường;
- đại hình thể;
- combat có năng lượng/động lượng lớn cần residue.

Reference có nhãn `FACT / CAVEAT / THEORETICAL / INTERPRETATION / MISLEADING / STORY-SPARK`.
NovelOS **không được promote một STORY-SPARK thành vật lý thật**.

Nếu project cố ý vượt vật lý thì canon thắng, nhưng phải xác định nó vượt bằng cơ chế nào và giữ hậu quả nhất quán. Không nhét số SI vào prose kỳ ảo chỉ vì reference có số; tính ở hậu trường, viết biểu hiện ở bề mặt.

### Rewrite/review

Nạp:
- `references/style-fidelity.md`
- `references/forbidden-style.md`
- `references/revision-checklist.md`
- `@novelos/skills/outline-engineering/references/attractiveness-standard.md` khi review nhắc độ lôi cuốn, reader pull, giữ độc giả, hook hoặc chán.
- `references/style-tests.md`
- `references/project-sample-library.md` khi cần chọn, đối chiếu hoặc đánh giá project voice/style samples; project samples chỉ hỗ trợ craft, không thay profile chính.

Global skill không được thay project voice bằng một giọng “chuẩn NovelOS”.

## Prose vitality and independent judgment

A good scene is not merely a correct sequence of facts. It must create the intended reader experience through the actual prose. Do not agree with a weak passage because its plan is approved, or reject a deliberate passage because it violates a generic formula. Distinguish:
- **Authorial intent:** what this scene is designed to accomplish.
- **Execution:** what the current words, rhythm, action and POV actually accomplish.
- **Reader effect:** what is likely to be felt, understood, remembered or anticipated.

When a real gap exists, describe it directly and propose a repair with trade-offs. Do not use indiscriminate compression as a universal remedy for weak prose. A scene may need sharper detail, a more embodied POV, stronger interaction, better rhythm or a more specific atmosphere; another scene may need summary and restraint. Choose according to function.

Do not treat cultivation scenes as manuals. A technique or rule can be conveyed through demonstration, sensation, a failed attempt, a choice, an interpersonal reaction, a cost or a changed possibility. Explanation is appropriate when clarity requires it, but repeated narrator conclusions after the scene has already shown the point often flatten discovery.

Avoid report-like cadence: repeated sequences of "he saw / asked / nodded / understood", identical sentence lengths, dialogue that only recites information, and paragraphs that state conclusions instead of allowing the reader to experience the moment. These are diagnostic patterns, not banned phrases; judge them in context.

For every substantial revision, compare the complete original and candidate. Ask whether the candidate gives the scene more life without damaging its intended pace, mystery, scale, focus, POV or canon. Keep the original when the candidate is merely longer or more ornate.


## Thi hành kế hoạch cảnh và bảo toàn dụng ý

Với tác vụ đã có `task-scene-plan`, Writer phải triển khai đúng ý đồ và các giới hạn của kế hoạch. Skill `novelos-scene-beat-planning` là nơi duy nhất định nghĩa cấu trúc chương/cảnh, chuỗi nhân quả, cách kết chương và ánh xạ vào output contract. Không lặp lại framework đó ở đây, không tự thêm field vào schema và không biến kế hoạch thành checklist bắt prose phải diễn đúng từng ô.

### Agency và đời sống của dàn nhân vật

Nhân vật hành động từ mong muốn, niềm tin, tri thức, lòng trung thành, nỗi sợ, giới hạn và lịch sử riêng. Đừng để nhân vật phụ bất động chờ nhân vật chính. Hãy để họ theo đuổi mục tiêu độc lập; lựa chọn của họ có thể tạo áp lực, cơ hội, hiểu lầm, món nợ hoặc hệ quả. Nhân vật chính vẫn có thể là trung tâm cảm xúc và kịch tính mà không phải người khởi xướng hay chiến thắng trong mọi việc.

Phân biệt nhân vật qua điều họ chú ý, che giấu, hiểu sai, coi trọng, né tránh và lựa chọn — không chỉ bằng câu cửa miệng. Đối thoại cần mang theo lịch sử quan hệ và lợi ích hiện tại; dùng hàm ý khi nhân vật có lý do không nói thẳng toàn bộ ý định.

### Thi hành prose

Ưu tiên chi tiết chính xác, có chọn lọc thay vì miêu tả dàn đều. Neo hành động vào không gian, năng lực, thời điểm và hệ quả. Điểm nhìn quyết định điều gì được chú ý và cách nó được diễn giải. Lượng giải thích phải tương xứng với tác động của nó lên lựa chọn hiện tại hoặc nhận thức của độc giả. Điều chỉnh nhịp câu và đoạn theo nhiệt độ cảm xúc, không áp một nhịp văn cố định cho toàn truyện.

### Sửa bản thảo

Bảo vệ chức năng sáng tác và giọng riêng của dự án. Một câu được làm sạch về kỹ thuật nhưng làm phẳng giọng văn, xóa hàm ý hoặc làm suy yếu agency của nhân vật thì không phải là cải thiện. Critic đưa ra chẩn đoán có căn cứ; Reviser chỉ sửa khi có lợi ích thực chất. Giữ lại lựa chọn nghệ thuật có chủ ý và ghi nhận trade-off đúng quy trình runtime.

## Lập kế hoạch cảnh

Với cảnh phức tạp, dùng `novelos-scene-beat-planning` để tạo `task-scene-plan` theo đúng contract và ánh xạ field đã định nghĩa ở skill đó. Skill viết prose này không định nghĩa scene card hoặc checklist cấu trúc thứ hai.

## Combat invariant

Một trận đánh tốt phải cho người đọc trả lời được:

1. hai bên đang muốn gì;
2. ai đang ở đâu;
3. vì sao đòn này dẫn tới đòn kế;
4. điều gì đã đổi sau mỗi pha;
5. cái giá nào đang tích;
6. thắng/thua làm thay đổi cục gì ngoài HP.

## Scenery invariant

Một trường cảnh tốt phải cho người đọc cảm được ít nhất ba lớp:

- **vật lý:** hình, chất, nhiệt, âm, mùi, độ cao, khoảng cách;
- **sinh hoạt/quyền lực:** ai sống ở đây, ai được đi đâu, nơi này được dùng để làm gì;
- **nhân quả:** cảnh này ép nhân vật làm/hiểu/sợ/muốn điều gì khác.

Không bắt mọi đoạn phải chứa đủ cả ba; đây là invariant của cả cảnh, không phải quota câu.

## Global ↔ project boundary

Global giữ:
- craft;
- motif;
- rubric;
- anti-pattern;
- workflow;
- cấu trúc scene/combat/scenery/progression/relationship.

Project giữ:
- canon;
- tên riêng;
- hệ tu luyện cụ thể;
- access/capability cụ thể;
- voice profile;
- approved prose samples;
- taboo/override riêng;
- source-owner loading rule.

Nếu một bài học project có thể dùng cho nhiều truyện, promote nó về global thay vì copy sang project khác.


## Last prose-mutating skill (Plan 02)

Writer writes in the requested language with PROJECT voice but does not run the entire Vietnamese specialist set. After Critic, needed Reviser and Writing Eval, the dedicated Vietnamese Final POLISH may change diction/cadence only. Runtime checks source/semantic invariants and derives worldDelta/nodeUsage from **that final output**, never from pre-polish prose.
