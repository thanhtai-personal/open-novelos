function languageCode(value) {
  const code = String(value ?? "").trim().toLowerCase();
  if (!code) return null;
  return /^(?:vi|vietnamese|tiếng việt|tieng viet)(?:[-_].*)?$/u.test(code) ? "vi" : "other";
}

function messageLanguage(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (/(?:answer|reply|respond|speak|write)\s+(?:in\s+)?english\b|(?:trả lời|nói|viết)\s+(?:bằng\s+)?tiếng anh/iu.test(text)) return "other";
  if (/(?:answer|reply|respond|speak|write)\s+(?:in\s+)?vietnamese\b|(?:trả lời|nói|viết)\s+(?:bằng\s+)?tiếng việt/iu.test(text)) return "vi";
  const vietnamese = (text.match(/\b(?:mình|bạn|truyện|chương|nhân vật|không|được|cảnh|dàn ý|tác giả|đang|này|thế nào|làm sao)\b/giu) ?? []).length;
  const english = (text.match(/\b(?:the|what|why|how|can|could|should|please|explain|chapter|story|character|this|that|where|does)\b/giu) ?? []).length;
  if (english >= 2 && vietnamese === 0) return "other";
  if (vietnamese >= 2 || /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(text)) return "vi";
  return null;
}

export function resolveAuthorConversationLanguage({ message, messageIsPreset = false, conversationLanguage, authorLanguage, projectDefaultLanguage } = {}) {
  return (messageIsPreset ? null : messageLanguage(message))
    ?? languageCode(conversationLanguage)
    ?? languageCode(authorLanguage)
    ?? languageCode(projectDefaultLanguage)
    ?? "other";
}

export function shouldApplyAuthorConversationSkill(language, savedPreference) {
  return language === "vi" && savedPreference === true;
}
