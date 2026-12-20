export type AiAssistantTab = {
  key: "guide" | "openai" | "anthropic";
  label: string;
  labelEn: string;
};

export function buildAiAssistantTabs(input?: {
  inProject?: boolean;
}): AiAssistantTab[];
