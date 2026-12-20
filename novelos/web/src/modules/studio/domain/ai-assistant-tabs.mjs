export function buildAiAssistantTabs({ inProject = true } = {}) {
  const tabs = [{ key: "guide", label: "Trợ lý hướng dẫn", labelEn: "Guide" }];
  if (inProject) {
    tabs.push(
      { key: "openai", label: "OpenAI", labelEn: "OpenAI" },
      { key: "anthropic", label: "Anthropic", labelEn: "Anthropic" },
    );
  }
  return tabs;
}
