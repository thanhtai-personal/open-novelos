/**
 * Single source of truth for Author Hub follow-up prompts.
 *
 * IDs are stable UI/action contracts. Increase a definition's version when its
 * prompt or execution semantics changes; presentation-only edits do not bump it.
 * Keep existing IDs and versions intact when adding future actions.
 *
 * Prompts are sent as a visible chat message by any host (ChatGPT, Claude).
 * They state intent, routing and hard limits only; the step-by-step procedure
 * lives in the NovelOS plugin skills and the live server workflow
 * (aiWorkflow.requiredSteps), so the prompt cannot drift from them.
 */

/** Shared routing for every creative action. */
const HUB_WORKFLOW_ROUTING = [
  '- Nạp và làm theo skill quy trình NovelOS của client trước khi thao tác: `novelos-author-workflow` cùng skill pha nêu bên dưới. Nếu client không có các skill này, làm theo hướng dẫn của NovelOS MCP server.',
  '- Kế hoạch thực thi lấy từ server, không lấy từ prompt này: gọi `prepareStoryContext` (viết chương: `prepareChapterWrite`) cho đúng project/target và làm theo `aiWorkflow.requiredSteps`, các gate, cảnh báo và nguồn/version trả về.',
  '- Danh sách chương chỉ định danh CHAPTER owner bằng `documentId`/`id` và `chapterNumber`; bỏ qua `version`/`status`. Đọc chính văn từ đúng owner qua `getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)`: editor Active → current Public → RAW có `version_number` cao nhất. Không chọn EDIT/APPROVED theo số; giữ nguyên version ID và `baseVersionId` qua các trang.',
  '- "Mã bản ghi" trên trang admin (sync_id) dùng trực tiếp làm `documentId` của `getStoryDocument` được. Chương tạo từ admin mà không có số chương (không hiện trong `listStoryChapters`, node CHAPTER-NNNN chưa có owner) thì hỏi tác giả số chương rồi gọi `assignChapterNumber(targetId, chapterNumber)` (có thể `dryRun` trước); không tự đoán số.',
  '- Mỗi stage sáng tác phải đọc skill GLOBAL/PROJECT được định tuyến bằng `getStorySkill` ngay trước khi dùng (tìm bằng `searchStorySkills` theo tên chính xác); không thay bằng trí nhớ chung, không đọc tràn thư viện skill.',
  '- Dàn ý và canon chỉ thay đổi qua proposal → validation → review. Chỉ tự duyệt khi tác giả đã giao việc tự duyệt và quyền `review.approve` còn hiệu lực. Không bao giờ approve RAW, tạo EDIT/PUBLIC hay publish.',
  '- Không giả vờ đã đọc, chạy, kiểm tra, lưu hay duyệt. Bước bị bỏ qua (theo chỉ thị tác giả qua `authorDirection`, hoặc do tool không khả dụng) phải báo rõ là chưa thực hiện.',
  '- Câu trả lời cuối có dữ liệu NovelOS: gọi `finalize_author_response` một lần với bản nháp đầy đủ; `approved` là true thì gửi nguyên bản nháp, ngược lại gửi `authorText` hoặc sửa hết các `issues` rồi gọi lại.',
].join('\n');

const HUB_CREATIVE_STANDARD = [
  '- Mặc định góc nhìn kể chuyện: hãy tưởng tượng bạn là nhân vật chính và kể lại câu chuyện từ trải nghiệm trực tiếp của người đó; mặc định ngôi thứ nhất, giới hạn theo tri thức/cảm nhận của nhân vật. Áp dụng cho narrative trong dàn ý và chính văn chương; chỉ đổi khi tác giả yêu cầu POV khác. Giữ schema/field cấu trúc trung tính và không bịa tri thức nội tâm.',
  '- Viết như một tác giả dày dạn của đúng thể loại PROJECT; giọng PROJECT và chỉ đạo của tác giả luôn được ưu tiên. Không sao chép tác phẩm khác.',
  '- Phản biện có căn cứ khi hướng đi yếu và đưa phương án cụ thể; không khen theo phản xạ, không bịa lỗi.',
  '- Cấu trúc hợp lệ hay Critic PASS không chứng minh văn hay. Không kéo dài, không thêm tuyến phụ hay lượt sửa giả để đạt checklist.',
].join('\n');

type HubPromptSpec = {
  title: string;
  goal: string;
  routing?: boolean;
  creative?: boolean;
  steps: readonly string[];
  limits?: readonly string[];
  report: string;
};

function buildAuthorHubPrompt(spec: HubPromptSpec): string {
  const numbered = spec.steps
    .map((step, index) => `${index + 1}. ${step}`)
    .join('\n');
  const parts = [
    `# NovelOS — ${spec.title}`,
    `## Mục tiêu\n${spec.goal}`,
    spec.routing
      ? `## Quy trình NovelOS bắt buộc\n${HUB_WORKFLOW_ROUTING}`
      : null,
    spec.creative ? `## Chuẩn sáng tác\n${HUB_CREATIVE_STANDARD}` : null,
    `## Các bước\n${numbered}`,
    spec.limits?.length
      ? `## Giới hạn\n${spec.limits.map((line) => `- ${line}`).join('\n')}`
      : null,
    `## Báo cáo\n${spec.report}`,
  ];
  return parts.filter((part): part is string => part !== null).join('\n\n');
}

/** Chapter stages shared by first and next chapter; the server plan may skip or add steps. */
const HUB_CHAPTER_STAGES =
  'Viết theo `novelos-chapter-continuity`, chạy đủ các stage có trong requiredSteps và đọc skill định tuyến trước mỗi stage: Scene Planner → Writer → Critic (DIAGNOSE) → Reviser (chỉ khi có lỗi thực chất; bản sửa phải tốt hơn bản gốc mới được nhận) → Writing Eval → Vietnamese Final (POLISH). Critic là chẩn đoán, không ép PASS; được giữ trade-off nghệ thuật có lý do nhưng không dùng nó để che lỗi canon/POV/continuity. Mặc định qualityMode=FULL; chỉ dùng FAST khi tác giả chọn viết nhanh.';

const HUB_CHAPTER_SAVE =
  'Suy worldDelta từ chính văn cuối (không từ dàn ý). Lưu bằng `createChapterDraft` với outlineLineage APPROVED chính xác; `settleChapterWorldState` trên đúng version RAW vừa lưu; đọc lại bằng `getStoryDocument` để xác minh version và nội dung.';

const HUB_HARD_GATE =
  'Chỉ dừng và trả quyết định cho tác giả khi gặp hard gate thật: thiếu quyền hoặc approval của tác giả, API không khả dụng, xung đột version còn sau khi đọc lại, hoặc quyết định sáng tác không thể suy ra an toàn. Thiếu cấu trúc có API hợp lệ để bổ sung là việc phải làm, không phải lý do dừng.';

export const AUTHOR_HUB_ACTIONS = [
  {
    id: 'idea-to-story',
    version: 7,
    label: 'Viết truyện từ ý tưởng',
    description: 'Bắt đầu từ một ý tưởng và hoàn thành chương đầu tiên.',
    prompt: buildAuthorHubPrompt({
      title: 'Viết truyện từ ý tưởng',
      goal: 'Từ ý tưởng của tác giả, đi tới Chương 1 đã lưu RAW. LƯỢT ĐẦU: chỉ hỏi đúng một câu — tác giả muốn kể câu chuyện gì (ý tưởng, thể loại, cảm giác muốn để lại cho độc giả) — rồi dừng; chưa đọc hay ghi dữ liệu.',
      routing: true,
      creative: true,
      steps: [
        'Sau khi có ý tưởng: dùng đúng project đã chọn (xác minh bằng `list_author_projects`), đọc PROJECT CURRENT — thể loại, giọng văn, canon hiện có.',
        'Làm rõ hạt nhân truyện, xung đột trung tâm và sức hút với độc giả; tách canon hiện có khỏi đề xuất mới và nêu lựa chọn tác giả cần quyết.',
        'Dựng dàn ý cuốn chiếu theo `novelos-outline-workflow`: chỉ các tầng cần cho Chương 1, qua proposal → validation → review. Không tạo hàng loạt mọi tầng trước khi viết. Nhân vật/canon mới cũng qua proposal.',
        `Viết Chương 1 bằng \`prepareChapterWrite\`. ${HUB_CHAPTER_STAGES}`,
        HUB_CHAPTER_SAVE,
      ],
      limits: [HUB_HARD_GATE],
      report:
        'Toàn văn Chương 1; version RAW đã lưu và trạng thái World State; dàn ý/canon đã đề xuất hay đã duyệt; các bước đã bỏ qua; quyết định tác giả cần đưa ra.',
    }),
  },
  {
    id: 'continue-chapter',
    version: 16,
    label: 'Viết chương tiếp',
    description:
      'Scrum dọc một chương: tự hoàn thiện Dàn ý · Story Graph · Canon · World Timeline rồi viết.',
    prompt: buildAuthorHubPrompt({
      title: 'Viết chương tiếp',
      goal: 'Viết đúng MỘT chương kế tiếp hợp lệ của project đã chọn, lưu thành RAW và trả toàn văn cho tác giả.',
      routing: true,
      creative: true,
      steps: [
        'Gọi `prepareChapterWrite` cho chương kế tiếp (gồm context, tiến độ và chương trước). Nếu `previousChapter.complete=false`, đọc tiếp bằng `getStoryDocument` từ `nextContentOffset` tới hết.',
        'Nếu chương chưa có chapter card/CHAPTER_OUTLINE đã APPROVED: bổ sung nhánh dàn ý tối thiểu cho đúng chương này theo `novelos-outline-workflow` (`prepareOutlineContext` → `validateOutlineCandidate` → `createOutlineProposal` → review). Không tạo dàn ý hàng loạt.',
        'Trước Writer, đọc nguồn thật: chapter card và outline cha APPROVED; toàn văn chương N−1 (editor Active → current Public → RAW mới nhất); World Timeline và trạng thái nhân vật gần nhất ≤ N−1; tuyến mở/phục bút cần giữ, trả hay hoãn. Chỉ khi còn khoảng trống cụ thể mới tìm idea/motif (`searchIdeas`/`searchMotifs`). Quản lý ngân sách context: đồ thị/timeline/projection là bộ nhớ dài thay nạp nguyên văn hàng chục chương — tra `searchStoryGraph`/`searchStoryKnowledge` lấy trạng thái, quan hệ, tuyến mở và đọc owner theo ID; nguyên văn khởi đầu khoảng 10 chương gần nhất khi context cho phép để giữ nhịp văn, giọng nhân vật, cảm xúc đang dở (toàn văn N−1 là sàn bắt buộc, context chật rút xuống nhưng không dưới sàn; đồ thị không thay sàn đó). Mười chương chưa đủ — tuyến đang dở dài, nhân vật quay lại sau lâu, cảm xúc/phục bút kéo từ đầu khối — thì đọc sâu thêm theo node/tuyến/chương đồ thị chỉ ra, có lúc hết cả khối văn, thay vì đọc mù. Đọc xong tổng kết trạng thái cần giữ (tiền/tài nguyên, tu vi/thương tích, vị trí/thời gian, quan hệ, bí mật từng người biết, tuyến mở/phục bút, cảm xúc đang dở, giọng/nhịp) rồi nén context: bỏ chi tiết đã settle tra lại được trong đồ thị, cảnh đã khép, nhân vật không liên quan chương này để dành context cho motif/ý tưởng/canon; không bỏ thông tin chưa settle, chưa có trong đồ thị hoặc chỉ có trong prose chưa củng cố — giữ lại hoặc settle trước. Chỉ sau khi nén mới tìm idea/motif theo khoảng trống sáng tạo cụ thể.',
        'Kiểm tra liên kết ACTIVE Story Graph của các nguồn sẽ dùng. Cạnh thiếu có nguồn đã xác minh thì bổ sung bằng `completeStoryGraphLinks` hoặc proposal; không tạo ID/cạnh giả. Graph stale/không khả dụng thì ghi NOT_VERIFIED.',
        'Khối văn: tự đánh giá số chương nhớ chắc theo độ dài chương/context thật, trừ 10–20 chương lấy kích cỡ khối, đếm chương trong khối hiện tại theo `novelos-chapter-continuity` (reference `chapter-block-graph.md`). Nếu khối trước vừa hết, củng cố đồ thị dữ liệu của khối đó (timeline/world state, entity/quan hệ/tuyến từ bằng chứng prose, cạnh thiếu, projection) trước khi viết chương này; settle/link từng chương không hoãn tới cuối khối. Tác giả waiver/FAST thì báo rõ đã bỏ lượt củng cố và continuity provisional.',
        HUB_CHAPTER_STAGES,
        HUB_CHAPTER_SAVE,
      ],
      limits: [HUB_HARD_GATE],
      report:
        'Toàn văn chương; version RAW đã lưu; World State settled hay provisional; nguồn và liên kết đã đọc/tạo; bước đã bỏ qua; rủi ro còn mở và quyết định cần tác giả.',
    }),
  },
  {
    id: 'rewrite-vietnamese',
    version: 8,
    label: 'Chỉnh lại chương với kỹ năng tiếng Việt',
    description:
      'Biên tập chương được chọn hoặc vừa viết; giữ nguyên diễn biến.',
    prompt: buildAuthorHubPrompt({
      title: 'Biên tập văn tiếng Việt cho chương',
      goal: 'Nâng độ tự nhiên, giọng kể, thoại và nhịp của một chương mà giữ nguyên diễn biến. Target: chương tác giả chỉ định; nếu không có, chương vừa viết gần nhất trong cuộc trò chuyện; còn mơ hồ thì hỏi đúng một câu.',
      routing: true,
      creative: true,
      steps: [
        'Dùng `novelos-chapter-continuity`. Đọc TOÀN VĂN target (editor Active → current Public → RAW mới nhất) bằng `getStoryDocument`, phân trang tới hết trên cùng một version.',
        'Đọc skill PROJECT về giọng văn trước, rồi GLOBAL `novelos-vietnamese-native-prose` và `novelos-prose-editing-rewrite` bằng `getStorySkill`.',
        'Critic DIAGNOSE trên chính văn → Reviser REWRITE chỉ các finding thực chất → Vietnamese Final POLISH. Không thay từ máy móc, không đồng nhất giọng thoại nhân vật, không cổ phong hóa gượng ép.',
        'Giữ nguyên canon, sự kiện, động cơ, POV, cấp độ sức mạnh, tài nguyên và timeline. Nếu buộc phải đổi dữ kiện thì dừng và hỏi tác giả.',
        'So sánh bản gốc với ứng viên. Chỉ lưu RAW mới bằng `createRevision` (đúng base version) khi ứng viên thực sự tốt hơn; nếu không, giữ bản gốc và không tạo RAW.',
      ],
      report:
        'Toàn văn sau biên tập (hoặc lý do giữ bản gốc); ba nhóm thay đổi quan trọng nhất; version đã lưu.',
    }),
  },
  {
    id: 'audit-outline',
    version: 6,
    label: 'Kiểm tra lại dàn ý qua list bugs',
    description: 'Rà soát dàn ý và trả về danh sách lỗi ưu tiên.',
    prompt: buildAuthorHubPrompt({
      title: 'Phản biện dàn ý',
      goal: 'Phản biện độc lập dàn ý CURRENT/APPROVED của project đã chọn và trả danh sách lỗi có thể hành động. Không sửa dàn ý, không tạo proposal, không approve.',
      routing: true,
      steps: [
        'Dùng `novelos-outline-workflow`. Đọc toàn bộ nhánh dàn ý CURRENT/APPROVED hiện có bằng `getActiveOutline`/`prepareOutlineContext`; lần theo lineage thực tế từ L1 tới mọi tầng đang tồn tại (L1–L7), gồm ARC_OUTLINE và CHAPTER_OUTLINE khi có. Không hardcode L1→L3, không giả định mọi nhánh có cùng độ sâu và không bỏ qua tầng sâu hơn.',
        'Đọc skill `novelos-outline-engineering` và `novelos-fiction-critic` bằng `getStorySkill`; dùng `searchStoryKnowledge`/`searchStoryGraph` để lấy bằng chứng.',
        'Kiểm tra logic nhân quả, động cơ và agency nhân vật, timeline, nhịp, setup/payoff, lineage, khả năng triển khai thành chương; đặc biệt L2/L3 bị biến thành danh sách chương trá hình hoặc nhảy cóc tu luyện.',
        'Phân loại P0 (mâu thuẫn, đứt lineage), P1 (đứt động cơ/nhân quả, nhịp, payoff), P2 (cơ hội nâng chất lượng). Mỗi mục: vị trí/stableId, bằng chứng, tác động tới độc giả, sửa tối thiểu. Gộp lỗi cùng căn nguyên; tách lỗi kiểm chứng được khỏi gu thẩm mỹ.',
      ],
      limits: [
        'Thiếu dữ liệu không phải lỗi tác phẩm. Không bịa lỗi cho đủ danh sách; nếu không thấy lỗi, nêu phạm vi đã đọc.',
      ],
      report:
        'Danh sách P0/P1/P2, phạm vi đã đọc và các quyết định tác giả cần đưa ra.',
    }),
  },
  {
    id: 'audit-story-graph',
    version: 8,
    label: 'Kiểm tra & hoàn thiện Story Graph',
    description:
      'Hoàn thiện cạnh nối của node hiện có tới đúng dàn ý, canon, nhân vật và tài nguyên được dùng.',
    prompt: buildAuthorHubPrompt({
      title: 'Hoàn thiện Story Graph',
      goal: 'Bổ sung các cạnh còn thiếu cho node đã tồn tại trong ACTIVE Story Graph, khớp với nguồn CURRENT/APPROVED. Thành phẩm là cạnh đã ghi và đọc lại được, không phải báo cáo lỗi.',
      routing: true,
      steps: [
        'Đọc skill `novelos-graph-integrity-audit` bằng `getStorySkill`. Đọc node và owner liên quan bằng `getStoryProgress`, `getActiveOutline`, `searchStoryGraph`, `getStoryDocument(auditGraph=true)`, `getStoryEntity`; phân trang tới hết.',
        'Với từng node, lập cạnh kỳ vọng từ nguồn: refinesFrom, parentId, data.next, references[] tới canon/nhân vật/địa điểm/tài nguyên thực sự được dùng. Không kế thừa toàn bộ cạnh của node cha, không gắn tài nguyên chỉ vì tên gần giống.',
        'Đối chiếu với Graph thực: ALREADY_CORRECT / NEED_ADD / NEED_REPAIR / UNVERIFIED theo exact ID và bằng chứng.',
        'Gọi `completeStoryGraphLinks` (có thể `dryRun` trước) cho các cạnh có nguồn xác minh; cạnh cần sửa nội dung owner thì qua proposal. Đọc lại Graph, chỉ tính ADDED khi đúng nguồn/đích/loại/chiều.',
        'Nếu đây là lượt củng cố cuối khối văn (khối = số chương AI nhớ chắc trừ 10–20), phạm vi là khối vừa viết: đối soát timeline/world state xuyên khối; entity/quan hệ/tuyến mở chỉ từ bằng chứng prose, không đóng phục bút chưa trả; owner thiếu đi `createEntityProposal`/`createCanonProposal` pending, chưa duyệt không phải dữ kiện active; verify `searchStoryGraph`/`searchStoryKnowledge` tra được entity/tuyến chính của khối và báo phần còn provisional/thiếu. Không tạo node khối văn.',
      ],
      limits: [
        'Không rebuild Graph khi chưa có quyền `story.graph.reconcile` do tác giả cấp (`reconcileStoryGraph`; AI không tự cấp quyền), không tạo node/ID/cạnh giả, không xóa cạnh hay node, không sửa canon hay viết chương.',
        'Nếu thiếu quyền hoặc API ghi, nêu một lần thao tác còn thiếu rồi dừng; không lặp lại kiểm toán hay chuyển sang PR.',
      ],
      report:
        'projectId; số node đã xét; số cạnh ALREADY_CORRECT/ADDED/REPAIRED/UNVERIFIED; vài cặp node → đích tiêu biểu; trạng thái COMPLETE/PARTIAL/BLOCKED.',
    }),
  },
  {
    id: 'build-world-timeline',
    version: 10,
    label: 'Xây World Timeline đến chương đã viết',
    description:
      'Đối chiếu trạng thái theo chương từ chính văn; hoàn thiện Character Projections sau khi có đúng hồ sơ nhân vật gốc.',
    prompt: buildAuthorHubPrompt({
      title: 'Đối chiếu World Timeline và Character Projections',
      goal: 'Dựa trên CHÍNH VĂN của các chương đã viết, hoàn thiện lớp trạng thái thế giới theo từng mốc chương: Chapter Point/Active Node, Character Projections của đúng các nhân vật liên quan, provenance theo chapterVersionId và các liên kết định danh cần thiết. Đây là timeline theo chương của narrative state, KHÔNG phải biên niên sử đại kỷ nguyên, không phải timeline sự kiện vĩ mô, cũng không phải timeline dự kiến trong outline.',
      routing: true,
      steps: [
        'Đọc định nghĩa World Timeline / World State, Character Projection và Chapter Point trong thuật ngữ cốt lõi NovelOS trước khi thao tác. Hiểu đúng: Timeline lưu trạng thái thế giới tại mốc chương; mỗi Character Projection là trạng thái sau chương của một nhân vật thực sự liên quan; Chapter Point là định danh chương ổn định trong ACTIVE Story Graph. Projection là dữ liệu dẫn xuất gắn với chương/nhân vật/version, không phải canon owner mới; nó materialize thành node `character-projection` trong ACTIVE Graph nhưng checkpoint timeline mới là authority, node không phải owner độc lập và không tự tạo tay. Lượt củng cố cuối khối văn (khối = số chương AI nhớ chắc trừ 10–20) dùng chính quy trình này cho khối vừa viết trước khi viết khối mới.',
        'Dùng `novelos-chapter-continuity`. Lấy `getStoryProgress` và `listStoryChapters` (đủ trang); dùng id/documentId và chapterNumber để định danh CHAPTER owner, bỏ qua version/status của inventory. Xác định phạm vi từ chương đầu có chính văn tới chương có chính văn mới nhất hoặc giới hạn tác giả chỉ định.',
        'Với từng CHAPTER owner, đọc toàn văn đúng nguồn CURRENT do NovelOS chọn (editor Active → current Public → RAW mới nhất) bằng `getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)`; giữ nguyên chapterVersionId/baseVersionId xuyên suốt mọi trang. Không chọn EDIT/APPROVED theo số phiên bản và không suy sự kiện từ outline.',
        'Từ chính văn, lập tập nhân vật liên quan theo ba trường hợp: xuất hiện/hành động trong chương; thay đổi trạng thái ngoài trang được chương xác lập; hoặc được nhắc tới với tác động thực sự tới continuity/cốt truyện. Resolve từng người về đúng Character Profile owner. Nếu nhân vật được xác định rõ nhưng chưa có file gốc, trước hết kiểm tra trùng lặp theo canonicalName và sourcePath trong cả story entity lẫn story document; nếu chưa có owner, tạo hồ sơ gốc bằng `createEntityProposal` với `entityType=CHARACTER`, `sourcePath` duy nhất dưới `characters/*.md`, `canonicalName`, `reason`, `proposedData`, `contentMd` và `knowledgeVersion` hiện hành. Proposal tạo review pending, chưa kích hoạt owner: chỉ tiếp tục projection sau khi review được approve hợp lệ (chỉ dùng quyền `review.approve` còn hiệu lực nếu tác giả đã cấp) và đọc lại đúng owner/sourcePath để lấy characterId. Nếu chưa có quyền duyệt, giữ proposal pending và báo BLOCKED cho nhân vật đó; không tạo projection trỏ vào proposal. Nếu danh tính/alias còn mơ hồ thì để unresolved, không tự tạo hồ sơ hoặc nối nhầm. Chỉ tạo projection cho nhân vật liên quan, không tạo cho toàn bộ cast và không tạo chỉ để kế thừa trạng thái cũ.',
        'Với từng projection, ghi trạng thái SAU chương chỉ từ bằng chứng trong chính văn: vị trí, tu vi/năng lực, thương tích/tình trạng, vật sở hữu, hoạt động, mục tiêu, quan hệ và tri thức nếu được xác lập. Trường không đổi có thể kế thừa từ projection hợp lệ gần nhất trước chương; trường không có chứng cứ giữ unknown/rỗng, không bịa. Mỗi projection phải gắn đúng characterId, chapterId, chapterVersionId, source hash và excerpt/evidence.',
        'Đọc checkpoint settled `CHAPTER_STATE_TIMELINE` và dữ liệu provisional `PROVISIONAL_CHAPTER_STATE_TIMELINE`; phân biệt checkpoint, projection current, missing và stale. Checkpoint đã xác nhận phải được giữ nguyên, không settle/rebuild lại chỉ vì manuscript version/hash đổi. Dù checkpoint tồn tại vẫn phải kiểm tra projection theo đúng chapterVersionId hiện hành. Nếu projection thiếu/stale, chỉ dùng `rebuild_character_projections` trên đúng RAW/EDIT source version khi stored worldDelta có evidence và công cụ hỗ trợ; dryRun trước, thực thi phần sửa an toàn rồi `inspect_character_projections` đọc lại. Không thay thế bước này bằng danh sách biến cố rời; chỉ đối chiếu chapter-end state checkpoint và Character Projection có provenance. Nếu thiếu worldDelta/evidence hoặc owner chưa được tạo/duyệt, báo chính xác trạng thái BLOCKED/UNRESOLVED thay vì dựng projection không có căn cứ.',
        'Với ACTIVE Story Graph, kiểm tra Chapter Point duy nhất của từng chapter, owner/version pointers và các liên kết định danh mà schema/runtime hiện hỗ trợ. Projection được kiểm tra bằng `inspect_character_projections` và tra được trong ACTIVE Graph dưới dạng node `character-projection` (cạnh `projection_at_chapter`/`projection_of_character`); checkpoint vẫn là authority, không sửa node trực tiếp. Không tạo Chapter Point trùng, không bịa ID/edge, không coi tên nhân vật là identity.',
        'Chỉ với chương CHƯA CÓ checkpoint xác nhận, nếu nguồn/version và worldDelta đủ bằng chứng, dùng `settleChapterWorldState` theo gate và quyền mà server trả về; không gửi `refreshExistingTimeline=true`. Nếu source không đủ điều kiện settle, giữ dữ liệu provisional và báo chính xác thiếu gì. Không settle lại checkpoint cũ trong tác vụ này.',
        'Sau mỗi sửa đổi, đọc lại checkpoint/projection/Chapter Point để xác minh đúng chapter, đúng source version, đúng Character Profile ID và evidence. Không tính thành công chỉ vì tool trả success hoặc số lượng projection tăng.',
      ],
      limits: [
        'Không biến task này thành biên niên sử đại kỷ nguyên, timeline biến cố tự do, world simulation hoặc việc bổ sung sự kiện cho outline. Không tạo event ledger độc lập; mục tiêu là trạng thái theo chương và Character Projections có owner/provenance/evidence hợp lệ.',
        'Không sửa chính văn, không tạo EDIT/PUBLIC, không publish, không approve RAW. Không ghi đè checkpoint settled đã tồn tại; không suy diễn sự kiện từ dàn ý, canon, ý tưởng hay motif.',
        'Không tạo projection cho nhân vật không liên quan; không tạo Canon nhân vật thứ hai; projection materialize thành node `character-projection` trong ACTIVE Graph do runtime chiếu từ checkpoint; không tự tạo/sửa node đó bằng tay, không coi nó là owner độc lập.',
        'Không cập nhật lại Timeline đã xác nhận chỉ vì version/hash đổi. Nếu version hiện hành khác version checkpoint, báo chênh lệch và giữ checkpoint; chỉ cập nhật checkpoint cũ khi tác giả ra lệnh rõ cho đúng chương.',
        'Không tạo projection khi Character Profile owner chưa được approve và đọc lại; không gắn projection vào entity proposal pending. Phân loại lỗ hổng trước khi sửa: Nếu không có lỗ hổng: không thay đổi dữ liệu và báo COMPLETE. Nếu có đúng một lỗ hổng: chạy dryRun trước, chỉ sửa đúng lỗ hổng đó, rồi đọc lại owner/projection/Graph để xác minh. Nếu có từ hai lỗ hổng độc lập trở lên: KHÔNG tự sửa hàng loạt; trình tác giả duyệt từng task và không tự approve hoặc publish. Nếu cần quyết định identity/continuity của tác giả, báo các trường hợp để tác giả quyết định.',
      ],
      report:
        'Số chương đã xét; chương mới nhất có chính văn; checkpoint settled/provisional; số Character Projection current/missing/stale/unresolved; Chapter Point và liên kết đã kiểm tra/sửa; cặp chương → nhân vật tiêu biểu; version nguồn; việc đã ghi và đã đọc lại; trạng thái COMPLETE/PARTIAL/BLOCKED.',
    }),
  },
  {
    id: 'grant-approve',
    version: 6,
    label: 'Cấp quyền duyệt',
    description:
      'Cho phép AI duyệt các nội dung đang chờ của dự án trong cuộc trò chuyện này.',
    prompt: buildAuthorHubPrompt({
      title: 'Cấp quyền duyệt',
      goal: 'Tác giả vừa bấm “Cấp quyền duyệt”: đây là chỉ thị cấp ngay quyền duyệt nội dung cho project đã chọn trong cuộc trò chuyện này. Không hỏi xác nhận lần hai trong chat.',
      steps: [
        'Xác minh project bằng `list_author_projects`; nếu chưa rõ project thì chỉ hỏi chọn project.',
        'Gọi `grant_review_approval_permission` với projectId đã xác minh, tuân thủ xác nhận của host nếu có.',
      ],
      limits: [
        'Cấp quyền không phải là duyệt: không tự gọi `approveReview` cho review nào chỉ vì vừa cấp quyền.',
        'Phạm vi chỉ quyền duyệt trên project này; không gồm từ chối, xóa, xuất bản hay project khác.',
      ],
      report:
        'GRANTED, DENIED hoặc NOT_VERIFIED kèm thời hạn do server trả về.',
    }),
  },
  {
    id: 'grant-soft-delete',
    version: 5,
    label: 'Cấp quyền xóa',
    description:
      'Cho phép AI xóa nội dung của dự án trong cuộc trò chuyện này. Nội dung bị xóa vẫn khôi phục được.',
    prompt: buildAuthorHubPrompt({
      title: 'Cấp quyền xóa',
      goal: 'Tác giả vừa bấm “Cấp quyền xóa”: đây là chỉ thị cấp ngay quyền xóa (xóa mềm, khôi phục được) cho project đã chọn trong cuộc trò chuyện này. Không hỏi xác nhận lần hai trong chat.',
      steps: [
        'Xác minh project bằng `list_author_projects`; nếu chưa rõ project thì chỉ hỏi chọn project.',
        'Gọi `grant_author_action_permission` với permission `story.soft_delete` và projectId đã xác minh, tuân thủ xác nhận của host nếu có.',
      ],
      limits: [
        'Cấp quyền không phải là xóa: không gọi `softDeleteStoryRecord`, không tự chọn bản ghi.',
        'Phạm vi chỉ quyền xóa trên project này; không gồm duyệt, từ chối, xuất bản, xóa vĩnh viễn hay project khác.',
      ],
      report:
        'GRANTED, DENIED hoặc NOT_VERIFIED kèm thời hạn do server trả về.',
    }),
  },
  {
    id: 'grant-rule-waiver',
    version: 1,
    label: 'Cấp quyền Bỏ qua luật',
    description:
      'Cho phép AI bỏ qua các luật NovelOS có thể bỏ qua trong cuộc trò chuyện hiện tại; mọi luật bị bỏ qua đều được ghi lại.',
    prompt: buildAuthorHubPrompt({
      title: 'Cấp quyền Bỏ qua luật',
      goal: 'Tác giả vừa bấm “Cấp quyền Bỏ qua luật”: đây là chỉ thị cấp ngay quyền `workflow.rule_waiver` cho project đã chọn trong cuộc trò chuyện này. Không hỏi xác nhận lần hai trong chat.',
      steps: [
        'Xác minh project bằng `list_author_projects`; nếu chưa rõ project thì chỉ hỏi chọn project.',
        'Gọi `grant_author_action_permission` với permission `workflow.rule_waiver` và projectId đã xác minh, tuân thủ xác nhận của host nếu có.',
      ],
      limits: [
        'Quyền này chỉ cho phép lưu kèm cảnh báo khi một luật có thể bỏ qua chưa đạt; vẫn phải cố gắng đáp ứng luật trước, và báo rõ mọi luật đã bỏ qua.',
        'Không bao giờ bỏ qua: quyền duyệt/xóa/từ chối, kiểm tra version, bằng chứng trích nguyên văn, quyền truy cập project, bảo vệ thông tin nội bộ và `finalize_author_response`.',
      ],
      report:
        'GRANTED, DENIED hoặc NOT_VERIFIED kèm thời hạn do server trả về.',
    }),
  },
] as const;

/**
 * Presentation-only action grouping. Keep stable action IDs and prompt versions;
 * new actions must appear in exactly one group.
 */
export const AUTHOR_HUB_ACTION_GROUPS = [
  {
    id: 'writing',
    label: 'Sáng tác',
    actionIds: ['continue-chapter', 'idea-to-story', 'rewrite-vietnamese'],
  },
  {
    id: 'continuity',
    label: 'Kiểm tra & hoàn thiện',
    actionIds: ['audit-story-graph', 'audit-outline', 'build-world-timeline'],
  },
  {
    id: 'permissions',
    label: 'Quyền hạn AI',
    actionIds: ['grant-approve', 'grant-soft-delete', 'grant-rule-waiver'],
  },
] as const;

export type AuthorHubActionId = (typeof AUTHOR_HUB_ACTIONS)[number]['id'];

// Session permission behind each permission action in the Hub.
export const AUTHOR_HUB_ACTION_PERMISSIONS = {
  'grant-approve': 'review.approve',
  'grant-soft-delete': 'story.soft_delete',
  'grant-rule-waiver': 'workflow.rule_waiver',
} as const;

const revokePrompt = (label: string, permission: string, tool: string) =>
  buildAuthorHubPrompt({
    title: `Thu hồi quyền ${label}`,
    goal: `Tác giả vừa bấm “Thu hồi” cho quyền ${label}: thu hồi ngay quyền \`${permission}\` của project đã chọn trong cuộc trò chuyện này. Không hỏi xác nhận lần hai trong chat.`,
    steps: [
      'Xác minh project bằng `list_author_projects`; nếu chưa rõ project thì chỉ hỏi chọn project.',
      tool,
    ],
    limits: [
      'Chỉ thu hồi đúng quyền này; không đổi nội dung truyện và không thu hồi quyền khác.',
    ],
    report: 'REVOKED, NOT_FOUND hoặc NOT_VERIFIED theo kết quả server trả về.',
  });

export const AUTHOR_HUB_REVOKE_PROMPTS: Record<
  keyof typeof AUTHOR_HUB_ACTION_PERMISSIONS,
  string
> = {
  'grant-approve': revokePrompt(
    'duyệt',
    'review.approve',
    'Gọi `revokeApprovalPermission` với projectId đã xác minh.',
  ),
  'grant-soft-delete': revokePrompt(
    'xóa',
    'story.soft_delete',
    'Gọi `revokeAuthorActionPermission` với payload.permission `story.soft_delete` và projectId đã xác minh.',
  ),
  'grant-rule-waiver': revokePrompt(
    'Bỏ qua luật',
    'workflow.rule_waiver',
    'Gọi `revokeAuthorActionPermission` với payload.permission `workflow.rule_waiver` và projectId đã xác minh. Từ lúc này mọi luật NovelOS phải được đáp ứng hoặc hỏi lại tác giả.',
  ),
};

export const AUTHOR_HUB_COMBINED_PERMISSION_PROMPT = buildAuthorHubPrompt({
  title: 'Cấp đồng thời hai quyền',
  goal: 'Tác giả đã chọn cả Quyền duyệt và Quyền xóa rồi bấm Cấp quyền: cấp đúng hai quyền này cho project đã chọn trong cuộc trò chuyện này. Không hỏi xác nhận lần hai trong chat.',
  steps: [
    'Xác minh project bằng `list_author_projects`.',
    'Gọi `grant_review_approval_permission` cho `review.approve` và `grant_author_action_permission` cho `story.soft_delete`, tuân thủ từng xác nhận của host.',
  ],
  limits: [
    'Không tự gọi `approveReview` hay `softDeleteStoryRecord`.',
    'Không gồm từ chối, xuất bản, xóa vĩnh viễn hay project khác. Thành công một quyền không có nghĩa quyền kia đã thành công.',
  ],
  report:
    'Từng quyền: GRANTED, DENIED hoặc NOT_VERIFIED kèm thời hạn do server trả về.',
});
