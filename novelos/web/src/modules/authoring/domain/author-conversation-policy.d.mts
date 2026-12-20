export function resolveAuthorConversationLanguage(input?: {
  message?: string;
  messageIsPreset?: boolean;
  conversationLanguage?: string;
  authorLanguage?: string;
  projectDefaultLanguage?: string;
}): "vi" | "other";
export function shouldApplyAuthorConversationSkill(language: "vi" | "other", savedPreference: boolean | null | undefined): boolean;
