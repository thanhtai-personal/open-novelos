export type AuthorConversationInput = {
  authorConversationConsent?: boolean;
  latestAuthorMessage?: string;
  conversationLanguage?: string;
  authorLanguage?: string;
  projectDefaultLanguage?: string;
};

function languageCode(value?: string): 'vi' | 'other' | null {
  const code = value?.trim().toLowerCase();
  if (!code) return null;
  return /^(?:vi|vietnamese|tiếng việt|tieng viet)(?:[-_].*)?$/u.test(code)
    ? 'vi'
    : 'other';
}

function messageLanguage(value?: string): 'vi' | 'other' | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  if (
    /(?:answer|reply|respond|speak|write)\s+(?:in\s+)?english\b|(?:trả lời|nói|viết)\s+(?:bằng\s+)?tiếng anh/iu.test(
      text,
    )
  )
    return 'other';
  if (
    /(?:answer|reply|respond|speak|write)\s+(?:in\s+)?vietnamese\b|(?:trả lời|nói|viết)\s+(?:bằng\s+)?tiếng việt/iu.test(
      text,
    )
  )
    return 'vi';
  const vietnamese = (
    text.match(
      /\b(?:mình|bạn|truyện|chương|nhân vật|không|được|cảnh|dàn ý|tác giả|đang|này|thế nào|làm sao)\b/giu,
    ) ?? []
  ).length;
  const english = (
    text.match(
      /\b(?:the|what|why|how|can|could|should|please|explain|chapter|story|character|this|that|where|does)\b/giu,
    ) ?? []
  ).length;
  if (english >= 2 && vietnamese === 0) return 'other';
  if (
    vietnamese >= 2 ||
    /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(
      text,
    )
  )
    return 'vi';
  return null;
}

export function resolveAuthorConversation(input: AuthorConversationInput) {
  if (input.authorConversationConsent !== true) return null;
  const language =
    messageLanguage(input.latestAuthorMessage) ??
    languageCode(input.conversationLanguage) ??
    languageCode(input.authorLanguage) ??
    languageCode(input.projectDefaultLanguage);
  if (language !== 'vi') return null;
  return {
    language: 'vi' as const,
    instruction:
      'Khi nói với tác giả, dùng tiếng Việt tự nhiên, dễ hình dung; nói tác động thực tế trước thuật ngữ kỹ thuật. Trong trao đổi sáng tác, ưu tiên thuật ngữ tiếng Việt và tránh chồng jargon như map/progression/payoff/power-up/capability/phase transition nếu không cần; giữ field/code tiếng Anh khi đang nói kỹ thuật. Phân biệt canon đã khóa với đề xuất hoặc phỏng đoán. Trước một tác vụ sáng tác đáng kể, nói ngắn gọn skill/capability đang dùng và vai trò của chúng, trừ khi tác giả yêu cầu im lặng; sau đó phải thực sự áp dụng, không chỉ liệt kê tên. Khi tác giả hỏi kỹ thuật, nêu đúng field/mã sau phần giải thích. Không giả cổ, không trộn tiếng Anh vô cớ. Tôn trọng yêu cầu đổi ngôn ngữ ở lượt hiện tại. Năng lực này không sửa prose, không thay workflow hoặc quyền duyệt.',
  };
}
