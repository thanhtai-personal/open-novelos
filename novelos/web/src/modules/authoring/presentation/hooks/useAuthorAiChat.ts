import { useState } from "react";
import type { AiEditorSuggestion } from "@/modules/authoring/domain/authoring.types";

type ChatHistoryRow = { role: "author" | "ai"; text: string };

export function useAuthorAiChat({
  busy,
  onAsk,
  onApply,
  autoApplyDefault,
}: {
  busy: boolean;
  onAsk: (message: string, messageIsPreset?: boolean) => Promise<AiEditorSuggestion | null>;
  onApply: (suggestion: AiEditorSuggestion) => void;
  autoApplyDefault: boolean;
}) {
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<ChatHistoryRow[]>([]);
  const [suggestion, setSuggestion] = useState<AiEditorSuggestion | null>(null);
  const [lastUsage, setLastUsage] = useState<AiEditorSuggestion["usage"]>(null);
  const [autoApply, setAutoApply] = useState(autoApplyDefault);
  const [appliedNotice, setAppliedNotice] = useState("");

  async function runPrompt(text: string, historyLabel?: string) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setAppliedNotice("");
    setHistory((rows) => [...rows, { role: "author", text: historyLabel || prompt }]);
    try {
      const result = await onAsk(prompt, Boolean(historyLabel));
      if (!result) return;
      setHistory((rows) => [...rows, { role: "ai", text: result.message }]);
      setLastUsage(result.usage ?? null);
      if (result.operation !== "none" && result.text) {
        if (autoApply) {
          onApply(result);
          setAppliedNotice("Đã đưa kết quả AI vào editor và tạo revision trước khi sửa. Có thể dùng “Hoàn tác AI” để phục hồi.");
        } else {
          setSuggestion(result);
        }
      }
    } catch {
      setHistory((rows) => [...rows, { role: "ai", text: "Tác vụ AI dừng trước khi có kết quả. Bản thảo chưa bị áp dụng thay đổi." }]);
    }
  }

  async function send() {
    const text = message.trim();
    if (!text) return;
    setMessage("");
    await runPrompt(text);
  }

  function applySuggestion() {
    if (!suggestion) return;
    onApply(suggestion);
    setSuggestion(null);
    setAppliedNotice("Đã đưa kết quả AI vào editor. Revision trước khi sửa đã sẵn sàng để hoàn tác.");
  }

  return {
    message,
    setMessage,
    history,
    suggestion,
    setSuggestion,
    lastUsage,
    autoApply,
    setAutoApply,
    appliedNotice,
    runPrompt,
    send,
    applySuggestion,
  };
}
