export const CHAPTER_LIST_CRAFT_CONTRACT = [
  'Mỗi chương phải có chức năng kịch tính riêng trong toàn tuyến, không chỉ là một sự kiện mới.',
  'Mỗi chương mở từ trạng thái cụ thể và kết ở một trạng thái đã đổi; thay đổi có thể nằm ở tri thức, quan hệ, lựa chọn, thế lực, tài nguyên, vị trí, năng lực hoặc nguy cơ.',
  'Nêu mong muốn gần của POV/nhân vật dẫn cảnh và lực cản cụ thể; hành động phải dẫn tới bước ngoặt, lựa chọn hoặc phát hiện có hệ quả.',
  'Chapter ending phải là hệ quả, câu hỏi, quyết định hoặc áp lực còn sống; không ép mọi chương dùng cliffhanger.',
  'Theo dõi tuyến phụ và nhân vật ngoài POV khi chúng đang vận động; không để mọi người chỉ chờ nhân vật chính.',
  'Đa dạng nhịp giữa hành động, điều tra, quan hệ, sinh hoạt, tu luyện, mưu cục và dư âm theo nhu cầu truyện; không dùng cùng một công thức cho các chương liên tiếp.',
  'Không tăng số chương bằng cảnh vụn hoặc lặp lại thông tin; gộp/tách theo biến chuyển tự nhiên và sức chứa kịch tính.',
  'OutlineNodeIds phải lấy nguyên từ tập node CURRENT + APPROVED được cấp; không tự tạo ID hoặc sửa canon.',
].join('\n');

const PROFILES = Object.freeze({
  compact: Object.freeze({
    id: 'compact',
    maxChaptersPerBatch: 1,
    promptRatio: 0.64,
    charsPerToken: 2.4,
    taskBudgetRatio: 0.8,
    systemInstruction: 'Bạn là kiến trúc sư danh sách chương. Tạo chapter card có chức năng kịch tính riêng, nhân quả rõ và biến chuyển thật; không thêm canon hoặc node ID.',
    requestRules: 'Chỉ trả JSON đúng schema. Mỗi card phải giữ ít nhất một outlineNodeIds được cấp. Nêu mục đích chương, mong muốn tức thời, lực cản, lựa chọn/bước ngoặt, cái giá hoặc hệ quả, trạng thái đầu-cuối và điểm nối chương sau. Không kéo dài bằng sự kiện vụn.',
  }),
  balanced: Object.freeze({
    id: 'balanced',
    maxChaptersPerBatch: 3,
    promptRatio: 0.72,
    charsPerToken: 2.6,
    taskBudgetRatio: 1.2,
    systemInstruction: 'Bạn là kiến trúc sư danh sách chương. Phân rã structured outline node CURRENT + APPROVED thành chapter card có tiến triển kịch tính, nhân quả và các tuyến truyện cùng chuyển động; không phát minh canon hoặc node ID.',
    requestRules: 'Chỉ trả JSON đúng schema. Mỗi card map tới ít nhất một outlineNodeIds được cấp; ghi rõ chức năng riêng của chương, mục tiêu/động cơ, xung đột cụ thể, bước ngoặt hoặc lựa chọn, hệ quả/cái giá, biến chuyển nhân vật/tuyến phụ khi có và điểm nối sang chương kế. Giữ tiếng Việt tự nhiên, không lặp lại cùng một nhịp chương.',
  }),
  rich: Object.freeze({
    id: 'rich',
    maxChaptersPerBatch: 6,
    promptRatio: 0.78,
    charsPerToken: 2.8,
    taskBudgetRatio: 1.55,
    systemInstruction: 'Bạn là kiến trúc sư cấu trúc truyện dài kỳ. Biến outline CURRENT + APPROVED thành chuỗi chapter card giàu nhân quả, mỗi chương có vai trò riêng, biến chuyển và lực kéo khác nhau. Tuyệt đối không phát minh canon hoặc node ID.',
    requestRules: 'Chỉ trả JSON đúng schema. Mỗi card map tới ít nhất một outlineNodeIds được cấp; tạo nhịp tăng tiến đa dạng giữa hành động, khám phá, quan hệ, đời sống, mưu cục, tu luyện và hệ quả khi phù hợp. Mỗi chương phải có chức năng riêng, mục tiêu, lực cản, bước ngoặt/lựa chọn, cái giá/hệ quả, thay đổi trạng thái và móc nối tự nhiên. Nối chính xác với batch trước; không đổi sự kiện thành chuỗi checklist, không lặp một công thức mở-đánh-thắng-kết ở nhiều chương.',
  }),
});

export function selectChapterListPromptProfile(numCtx) {
  const value = Math.max(1, Number(numCtx ?? 0) || 8192);
  if (value >= 32_768) return PROFILES.rich;
  if (value >= 12_288) return PROFILES.balanced;
  return PROFILES.compact;
}

export function splitChapterRange(from, to, maxChaptersPerBatch = 3) {
  const start = Math.max(1, Math.trunc(Number(from) || 1));
  const end = Math.max(start, Math.trunc(Number(to) || start));
  const size = Math.max(1, Math.trunc(Number(maxChaptersPerBatch) || 1));
  const batches = [];
  for (let batchFrom = start; batchFrom <= end; batchFrom += size) {
    batches.push({ from: batchFrom, to: Math.min(end, batchFrom + size - 1) });
  }
  return batches;
}

const COMPACT_OUTLINE_FIELDS = [
  'id', 'title', 'summary', 'story', 'decisiveChoice', 'consequence', 'carryover',
  'dramaticFunction', 'chapterPurpose', 'nearDesire', 'conflict', 'choice', 'price', 'entryState', 'exitState', 'relationshipMovement', 'subplotMovement', 'readerQuestion', 'chapterHook',
  'status', 'type', 'arcRole', 'startState', 'nearDesire', 'stakes', 'opposition',
  'actionChain', 'resistance', 'turningPoint', 'climax', 'endState', 'relationshipMovement',
  'capabilityMovement', 'worldMovement', 'readerFeeling', 'mustDescribe', 'describeLightly',
  'povKnowledge', 'authorSecret', 'continuityIn', 'continuityOut', 'foreshadowIntent',
  'openDecisions', 'canonNodeIds',
];

export function outlineNodesForPrompt(nodes, profile) {
  if (profile?.id !== 'compact') return nodes ?? [];
  return (nodes ?? []).map((node) => {
    const compact = {};
    for (const field of COMPACT_OUTLINE_FIELDS) {
      const value = field === 'title' ? (node?.title ?? node?.label) : node?.[field];
      if (value !== undefined && value !== null && value !== '') compact[field] = value;
    }
    return compact;
  });
}

export function estimatePromptTokens(text, charsPerToken = PROFILES.balanced.charsPerToken) {
  return Math.ceil(String(text ?? '').length / Math.max(1, Number(charsPerToken) || PROFILES.balanced.charsPerToken));
}

export function chapterListContextBudget({ numCtx, fixedPrompt = '', profile = null } = {}) {
  const selected = profile ?? selectChapterListPromptProfile(numCtx);
  const promptTokenBudget = Math.floor(Math.max(1, Number(numCtx ?? 8192)) * selected.promptRatio);
  const totalPromptChars = Math.floor(promptTokenBudget * selected.charsPerToken);
  return Math.max(800, totalPromptChars - String(fixedPrompt ?? '').length);
}

export function fitChapterListContext(text, maxChars, numCtx = 8192) {
  const raw = String(text ?? '');
  const limit = Math.max(0, Math.trunc(Number(maxChars) || 0));
  if (raw.length <= limit) return raw;
  const marker = `\n\n--- CONTEXT ĐÃ RÚT GỌN THEO ROUTE ${numCtx} TOKENS ---\n\n`;
  if (limit <= marker.length) return raw.slice(0, limit);
  const available = limit - marker.length;
  const head = Math.floor(available * 0.7);
  return `${raw.slice(0, head)}${marker}${raw.slice(-(available - head))}`;
}
