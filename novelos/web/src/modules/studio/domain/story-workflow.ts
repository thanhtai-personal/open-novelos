export type StoryWorkflowStage = {
  id: string;
  index: number;
  titleVi: string;
  titleEn: string;
  shortVi: string;
  shortEn: string;
  inputVi: string;
  inputEn: string;
  outputVi: string;
  outputEn: string;
  promptFile: string;
  aiActionVi: string;
  aiActionEn: string;
  authorGateVi: string;
  authorGateEn: string;
  automatedFromIdea: boolean;
};

export const STORY_WORKFLOW_STAGES: StoryWorkflowStage[] = [
  {
    id: "idea", index: 1, titleVi: "Ý tưởng", titleEn: "Idea",
    shortVi: "Một tiền đề đáng phát triển, chưa phải Canon.", shortEn: "A premise worth developing, not canon yet.",
    inputVi: "WIDEA / IDEA, cảm hứng, ràng buộc ban đầu",
    inputEn: "WIDEA / IDEA, inspiration, initial constraints",
    outputVi: "Khung truyện",
    outputEn: "Story Blueprint",
    promptFile: "00-idea-to-blueprint.md",
    aiActionVi: "Phân tích tiền đề, lời hứa với độc giả và những quyết định còn bỏ ngỏ.",
    aiActionEn: "Analyze the premise, reader promise, and open decisions.",
    authorGateVi: "Xem và chỉnh tiền đề nếu muốn.",
    authorGateEn: "Review and adjust the premise if desired.",
    automatedFromIdea: true,
  },
  {
    id: "blueprint", index: 2, titleVi: "Khung truyện", titleEn: "Story Blueprint",
    shortVi: "Đề xuất lời hứa, thể loại, trục nhân vật, xung đột và hướng kết.", shortEn: "Proposes the promise, genre, character axis, conflict, and ending direction.",
    inputVi: "Ý tưởng đã chọn hoặc định hướng của tác giả",
    inputEn: "Selected idea or author direction",
    outputVi: "Khung truyện ở trạng thái DRAFT_REVIEW",
    outputEn: "Blueprint in DRAFT_REVIEW status",
    promptFile: "00-idea-to-blueprint.md",
    aiActionVi: "Tạo khung ra quyết định trước khi chia dàn ý.",
    aiActionEn: "Create a decision framework before outlining.",
    authorGateVi: "Xem và chỉnh lời hứa truyện khi cần.",
    authorGateEn: "Review and adjust the story promise when needed.",
    automatedFromIdea: true,
  },
  {
    id: "level1", index: 3, titleVi: "Dàn ý cấp 1", titleEn: "Outline Level 1",
    shortVi: "Trục truyện tổng thể: điểm khởi đầu, đích đến và những chuyển động lớn cần thiết.", shortEn: "Macro spine: start, destination, and major movements when useful.",
    inputVi: "Khung truyện nếu có, hoặc định hướng trực tiếp",
    inputEn: "Story Blueprint if available, or direct story direction",
    outputVi: "Một trục truyện cấp 1",
    outputEn: "One Level 1 story spine",
    promptFile: "10-blueprint-to-level1.md",
    aiActionVi: "Biến lời hứa truyện thành 5–9 chuyển động lớn có quan hệ nhân quả.",
    aiActionEn: "Turn the story promise into 5–9 causal major movements.",
    authorGateVi: "Duyệt L1 trước khi AI tạo L2.",
    authorGateEn: "Approve L1 before AI creates L2.",
    automatedFromIdea: true,
  },
  {
    id: "level2", index: 4, titleVi: "Dàn ý cấp 2", titleEn: "Outline Level 2",
    shortVi: "Chia trục truyện thành các chặng có trạng thái đầu, lực cản, bước ngoặt và trạng thái cuối.", shortEn: "Expands the spine into causal phases.",
    inputVi: "Node L1 CURRENT đã duyệt khi AI tạo; tác giả có thể tự chỉnh",
    inputEn: "Approved CURRENT L1 node for AI; authors may edit directly",
    outputVi: "6–12 chặng ở cấp 2",
    outputEn: "6–12 Level 2 phases",
    promptFile: "20-level1-to-level2.md",
    aiActionVi: "Mở rộng từng chuyển động thành một chặng, giữ quan hệ nhân quả và tạo áp lực đa dạng.",
    aiActionEn: "Expand each movement into a phase while preserving causality and varied pressure.",
    authorGateVi: "Duyệt L2 trước khi AI tạo L3.",
    authorGateEn: "Approve L2 before AI creates L3.",
    automatedFromIdea: true,
  },
  {
    id: "level3", index: 5, titleVi: "Dàn ý cấp 3", titleEn: "Outline Level 3",
    shortVi: "Cụ thể hóa mỗi chặng thành các mạch truyện đủ rõ để chia chương khi tác giả muốn.", shortEn: "Materializes phases into chapterizable arcs when the author wants them.",
    inputVi: "Node L2 CURRENT đã duyệt khi AI tạo; tác giả có thể tự chỉnh",
    inputEn: "Approved CURRENT L2 node for AI; authors may edit directly",
    outputVi: "2–5 mạch truyện cho mỗi chặng",
    outputEn: "2–5 arcs for each phase",
    promptFile: "30-level2-to-level3.md",
    aiActionVi: "Xác định mục tiêu gần, thế đối đầu, chuỗi hành động, bước đảo chiều, lựa chọn và hậu quả.",
    aiActionEn: "Define near-term goals, opposition, action chains, reversals, choices, and consequences.",
    authorGateVi: "Duyệt L3 trước khi AI chia chương hoặc tạo cấp sâu hơn.",
    authorGateEn: "Approve L3 before AI chapterization or deeper refinement.",
    automatedFromIdea: true,
  },
  {
    id: "chapters", index: 6, titleVi: "Danh sách chương", titleEn: "Chapter List",
    shortVi: "Chia mạch truyện thành các thẻ chương theo đơn vị diễn biến tự nhiên.", shortEn: "Splits arcs into natural chapter units.",
    inputVi: "Node dàn ý CURRENT đã duyệt và đủ chi tiết khi AI chia chương",
    inputEn: "Approved, sufficiently detailed CURRENT outline node for AI chapterization",
    outputVi: "Thẻ chương / danh sách chương",
    outputEn: "Chapter cards / chapter list",
    promptFile: "40-level3-to-chapter-list.md",
    aiActionVi: "Chia chương theo trọng tâm ý nghĩa, tính liền mạch và dòng diễn biến tự nhiên.",
    aiActionEn: "Split into chapters by semantic center, continuity, and natural flow.",
    authorGateVi: "Xem nhịp, số chương và tính liền mạch nếu cần; không chạy theo chỉ tiêu.",
    authorGateEn: "Review pacing, chapter count, and continuity when needed; do not chase quotas.",
    automatedFromIdea: false,
  },
  {
    id: "scene", index: 7, titleVi: "Cảnh / Nhịp", titleEn: "Scene / Beat",
    shortVi: "Phân rã một chương thành chuỗi cảnh và nhịp, có vị trí viết rõ ràng.", shortEn: "Breaks a chapter into scenes and beats with a narrative cursor.",
    inputVi: "Thẻ chương gắn với dàn ý đã duyệt khi AI lập cảnh",
    inputEn: "Chapter card linked to approved outline when AI plans scenes",
    outputVi: "Kế hoạch Cảnh / Nhịp",
    outputEn: "Scene / Beat plan",
    promptFile: "50-chapter-to-scene-beat.md",
    aiActionVi: "Lập cảnh, nhịp, mục tiêu, lực cản và điểm dừng.",
    aiActionEn: "Plan scenes, beats, goals, resistance, and stopping points.",
    authorGateVi: "Xem logic cảnh trước hoặc trong lúc viết nếu cần.",
    authorGateEn: "Review scene logic before or during writing when needed.",
    automatedFromIdea: false,
  },
  {
    id: "prose", index: 8, titleVi: "Lời văn", titleEn: "Prose",
    shortVi: "Viết từng đoạn theo đúng vị trí Cảnh / Nhịp và giọng văn của dự án.", shortEn: "Writes prose chunks against the current Scene / Beat cursor.",
    inputVi: "Thẻ chương, dàn ý đã duyệt + Canon + hồ sơ sáng tác",
    inputEn: "Chapter card, approved outline + canon + writing profile",
    outputVi: "Raw → Approved → Public (ba bản riêng)",
    outputEn: "Raw → Approved → Public (three separate versions)",
    promptFile: "60-scene-beat-to-prose.md",
    aiActionVi: "Viết, Critic kiểm tra; chỉ Reviser khi có lỗi cần sửa, rồi lưu Raw để duyệt.",
    aiActionEn: "Write, review with Critic, revise only when needed, then save Raw for review.",
    authorGateVi: "Tác giả duyệt Raw, hoặc cấp quyền duyệt rõ ràng cho AI.",
    authorGateEn: "The author approves Raw or explicitly delegates approval to AI.",
    automatedFromIdea: false,
  },
];
