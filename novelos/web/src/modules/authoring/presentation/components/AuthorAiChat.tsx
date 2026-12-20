import { Bot, Check, Feather, Gauge, Loader2, MessageSquareText, Send, Sparkles, Square, WandSparkles, X } from "lucide-react";
import type { ReactNode } from "react";
import type { AiEditorSuggestion, AiModelOption } from "@/modules/authoring/domain/authoring.types";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";
import { useAuthorAiChat } from "@/modules/authoring/presentation/hooks/useAuthorAiChat";
import { formatUiDecimal, formatUiNumber } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useAuthorConversationPreference } from "@/modules/authoring/presentation/hooks/useAuthorConversationPreference";

const QUICK_ACTIONS: Array<{ label: readonly [vietnamese: string, english: string]; prompt: string; icon: ReactNode; requiresSelection?: boolean }> = [
  {
    label: ["Viết nhịp hiện tại", "Write current beat"],
    prompt: "Viết tiếp chính văn từ đúng điểm đang dừng và thực hiện currentBeat của Scene/Beat narrative cursor. Không tự nhảy sang scene sau, không bỏ qua beat chưa hoàn tất, không tóm tắt lại phần đã có. Trả nội dung để nối trực tiếp vào cuối bản thảo.",
    icon: <Feather className="h-4 w-4" />,
  },
  {
    label: ["Viết lại đoạn đã chọn", "Rewrite selection"],
    prompt: "Viết lại đoạn đang chọn tự nhiên, giàu hình ảnh và đúng giọng truyện hơn. Giữ nguyên sự kiện, dữ kiện và canon. Thay trực tiếp đoạn đang chọn.",
    icon: <WandSparkles className="h-4 w-4" />,
    requiresSelection: true,
  },
  {
    label: ["Tăng cảm xúc", "Deepen emotion"],
    prompt: "Chỉnh đoạn đang chọn để cảm xúc và nội tâm tự nhiên hơn, tránh kể cảm xúc thẳng và tránh văn AI. Không đổi sự kiện hoặc canon.",
    icon: <Sparkles className="h-4 w-4" />,
    requiresSelection: true,
  },
  {
    label: ["Siết nhịp", "Tighten pacing"],
    prompt: "Chỉnh đoạn đang chọn để nhịp gọn, lực kéo tốt hơn, bỏ câu thừa và thuyết minh lộ. Không làm mất thông tin cốt truyện cần thiết.",
    icon: <Gauge className="h-4 w-4" />,
    requiresSelection: true,
  },
];

export function AuthorAiChat({
  models,
  selectedModelId,
  onModelChange,
  busy,
  onAsk,
  onCancel,
  onApply,
  hasSelection = false,
  autoApplyDefault = true,
  onClose,
  fallbackPrompt = "",
  onCloseFallbackPrompt,
}: {
  models: AiModelOption[];
  selectedModelId: string;
  onModelChange: (modelId: string) => void;
  busy: boolean;
  onAsk: (message: string, messageIsPreset?: boolean) => Promise<AiEditorSuggestion | null>;
  onCancel: () => void | Promise<void>;
  onApply: (suggestion: AiEditorSuggestion) => void;
  hasSelection?: boolean;
  autoApplyDefault?: boolean;
  onClose?: () => void;
  fallbackPrompt?: string;
  onCloseFallbackPrompt?: () => void;
}) {
  const { language, t } = useUiLanguage();
  const preference = useAuthorConversationPreference();
  const { account, error: preferenceError, saving: savingPreference } = preference;
  const chat = useAuthorAiChat({ busy, onAsk: async (message, preset) => {
    if (!preset) {
      const toggle = message.trim().match(/^(bật|tắt)\s+(?:skill|kỹ năng)\s+(?:giao tiếp\s+)?tiếng việt[.!]?$/iu);
      if (toggle) {
        const enabled = toggle[1].toLowerCase() === "bật";
        const saved = await preference.update(enabled);
        return { message: saved ? (enabled ? "Đã bật giao tiếp tiếng Việt cho tài khoản của bạn." : "Đã tắt giao tiếp tiếng Việt cho tài khoản của bạn.") : "Chưa lưu được lựa chọn. Hãy thử lại.", operation: "none", text: "", provider: "ollama", model: "NovelOS" };
      }
    }
    return onAsk(message, preset);
  }, onApply, autoApplyDefault });

  return (
    <aside className="flex h-full min-h-[32rem] flex-col overflow-hidden bg-panel">
      <div className="border-b border-slate-800/80 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex items-center gap-2 font-medium text-emerald-100"><Bot className="h-4 w-4 text-emerald-300" /> {t("AI đồng tác giả", "AI co-author")}</div>
            <InstructionView title={t("Cách giao việc cho AI", "How to brief the AI")} tooltip={t("Chọn đoạn khi muốn sửa cục bộ; kết quả có thể đưa thẳng vào trình soạn thảo và luôn tạo một phiên bản để hoàn tác.", "Select text for a local edit; results can be applied directly and always create a revision for undo.")} tone="help">
              <div className="grid gap-3">
                <p>{t("Dùng “Viết nhịp hiện tại” để nối chính văn đúng vị trí đang viết trong kế hoạch Cảnh/Nhịp.", "Use “Write current beat” to continue the prose at the current Scene/Beat cursor.")}</p>
                <p>{t("Muốn viết lại, tăng cảm xúc hoặc siết nhịp, hãy chọn đoạn cần sửa trong trình soạn thảo trước.", "Select text in the editor before rewriting, deepening emotion, or tightening pacing.")}</p>
                <p>{t("Bật áp dụng trực tiếp để đưa kết quả vào bản nháp ngay; NovelOS vẫn tạo phiên bản trước khi sửa.", "Enable direct apply to insert the result into the draft; NovelOS still creates a revision first.")}</p>
              </div>
            </InstructionView>
          </div>
          {onClose && <ActionButton size="sm" variant="ghost" onClick={onClose} aria-label={t("Đóng trợ lý AI", "Close AI assistant")} className="w-9 shrink-0 px-0" icon={<X className="h-4 w-4" />}><span className="sr-only">{t("Đóng", "Close")}</span></ActionButton>}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {QUICK_ACTIONS.map((action) => (
            <ActionButton
              key={action.label[0]}
              variant="secondary"
              aria-label={action.requiresSelection && !hasSelection ? t(`${action.label[0]}: cần chọn một đoạn trong trình soạn thảo`, `${action.label[1]}: select text in the editor first`) : t(...action.label)}
              disabled={busy || Boolean(action.requiresSelection && !hasSelection)}
              onClick={() => void chat.runPrompt(action.prompt, t(...action.label))}
              className="min-h-11 justify-start rounded-lg px-3 text-left text-xs"
              icon={<span className="text-indigo-ink/80">{action.icon}</span>}
            >
              {t(...action.label)}
            </ActionButton>
          ))}
        </div>

        <div className="mt-3 grid gap-2">
          <label className="grid gap-1 text-[11px] uppercase tracking-[.14em] text-slate-600">
            {t("Mô hình AI", "AI model")}
            <select value={selectedModelId} onChange={(event) => onModelChange(event.target.value)} className="w-full min-w-0 max-w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs normal-case tracking-normal text-slate-300 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50">
              {models.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[11px] text-slate-500">
            <input type="checkbox" checked={chat.autoApply} onChange={(event) => chat.setAutoApply(event.target.checked)} />
            {t("Áp dụng trực tiếp vào trình soạn thảo", "Apply directly in the editor")}
          </label>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
        {account.user.vietnameseAuthorConversationEnabled == null && (
          <div className="rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-3 text-xs leading-5 text-slate-300">
            <p>{t("Bạn có muốn NovelOS dùng cách trò chuyện tiếng Việt tự nhiên với bạn không? Lựa chọn này được lưu theo tài khoản và chỉ hỏi một lần.", "Would you like NovelOS to use its natural Vietnamese conversation style? Your choice is saved to your account; we ask only once.")}</p>
            <div className="mt-2 flex gap-2">
              <ActionButton size="sm" variant="success" disabled={savingPreference} onClick={() => void preference.update(true)}>{t("Đồng ý", "Yes")}</ActionButton>
              <ActionButton size="sm" variant="ghost" disabled={savingPreference} onClick={() => void preference.update(false)}>{t("Không, cảm ơn", "No, thanks")}</ActionButton>
            </div>
          </div>
        )}
        {account.user.vietnameseAuthorConversationEnabled != null && (
          <button type="button" disabled={savingPreference} onClick={() => void preference.update(!account.user.vietnameseAuthorConversationEnabled)} className="text-xs text-slate-500 underline hover:text-slate-300">
            {account.user.vietnameseAuthorConversationEnabled ? t("Tắt cách trò chuyện tiếng Việt", "Turn off Vietnamese conversation style") : t("Bật cách trò chuyện tiếng Việt", "Turn on Vietnamese conversation style")}
          </button>
        )}
        {preferenceError && <p className="text-xs text-destructive">{preferenceError}</p>}
        {fallbackPrompt && onCloseFallbackPrompt ? <GptFallbackPrompt prompt={fallbackPrompt} onClose={onCloseFallbackPrompt} /> : null}
        {chat.history.length === 0 && <div className="rounded-lg border border-emerald-300/10 bg-emerald-300/[.035] p-3 text-xs leading-5 text-slate-500"><MessageSquareText className="mb-2 h-4 w-4 text-emerald-300/70" />{t("Chưa có trao đổi với AI trong phiên này.", "No AI conversation in this session yet.")}</div>}
        {chat.history.map((item, index) => (
          <div key={index} className={`rounded-lg p-3 text-xs leading-5 ${item.role === "author" ? "ml-5 bg-emerald-300/8 text-emerald-100" : "mr-5 bg-slate-950/70 text-slate-300"}`}>{item.text}</div>
        ))}
        <AnimatedReveal show={busy}>
          <div className="rounded-lg border border-emerald-300/10 bg-emerald-300/[.035] p-3 text-xs text-slate-400">
            <div className="flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-300" /> {t("AI đang đọc ngữ cảnh và xử lý…", "AI is reading context and working…")}</div>
            <ActionButton size="sm" variant="danger" className="mt-3" onClick={() => void onCancel()} icon={<Square className="h-3.5 w-3.5" />}>{t("Hủy tác vụ", "Cancel task")}</ActionButton>
          </div>
        </AnimatedReveal>
        <InlineNotice show={Boolean(chat.appliedNotice)} tone="success" visibleClassName="">{chat.appliedNotice}</InlineNotice>
        <AnimatedReveal show={chat.lastUsage?.contextUsedTokens != null}>
          {chat.lastUsage?.contextUsedTokens != null && (
            <div className={`rounded-lg border p-3 text-xs ${chat.lastUsage.contextPercent != null && chat.lastUsage.contextPercent >= 85 ? "border-amber-300/20 bg-amber-300/5 text-amber-100" : "border-emerald-300/15 bg-emerald-300/5 text-emerald-100"}`}>
              <div className="flex items-center justify-between gap-3"><span>{chat.lastUsage.model.includes("EVA-Qwen2.5") ? "EVA 14B" : chat.lastUsage.model.includes("HighIQ") ? "HighIQ 9B" : chat.lastUsage.model}</span><b>{formatUiDecimal(chat.lastUsage.contextPercent, language)}% {t("ngữ cảnh", "context")}</b></div>
              <div className="mt-1 text-[11px] opacity-70">{formatUiNumber(chat.lastUsage.contextUsedTokens, language)} / {formatUiNumber(chat.lastUsage.contextWindowTokens, language)} · ↑ {formatUiNumber(chat.lastUsage.inputTokens, language)} · ↓ {formatUiNumber(chat.lastUsage.outputTokens, language)}</div>
              {chat.lastUsage.languageRepaired && <div className="mt-1 text-[11px] text-amber-200">{t("Đã tự sửa kết quả AI từ tiếng Anh sang tiếng Việt.", "The AI result was automatically repaired from English to Vietnamese.")}</div>}
            </div>
          )}
        </AnimatedReveal>

        <AnimatedReveal show={Boolean(chat.suggestion)}>
          {chat.suggestion && (
            <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-3">
              <div className="text-xs font-medium text-amber-100">{t("AI đề xuất chỉnh nội dung", "AI suggested an edit")}</div>
              <div className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap text-xs leading-5 text-amber-100/70">{chat.suggestion.text}</div>
              <div className="mt-3 flex gap-2">
                <ActionButton size="sm" variant="success" onClick={chat.applySuggestion} icon={<Check className="h-3.5 w-3.5" />}>{t("Đưa vào trình soạn thảo", "Apply in editor")}</ActionButton>
                <ActionButton size="sm" variant="ghost" onClick={() => chat.setSuggestion(null)} icon={<X className="h-3.5 w-3.5" />}>{t("Bỏ qua", "Dismiss")}</ActionButton>
              </div>
            </div>
          )}
        </AnimatedReveal>
      </div>

      <div className="border-t border-slate-800/80 p-3">
        <textarea value={chat.message} maxLength={20_000} onChange={(event) => chat.setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void chat.send(); } }} rows={3} placeholder={t("Giao việc cho AI…", "Brief the AI…")} className="w-full resize-none rounded-md border border-slate-700 bg-slate-950 p-3 text-sm leading-5 outline-none placeholder:text-slate-700 transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
        <ActionButton variant="ai" onClick={() => void chat.send()} disabled={busy || !chat.message.trim()} className="mt-2 w-full" icon={<Send className="h-4 w-4" />}>{t("Giao cho AI", "Send to AI")}</ActionButton>
      </div>
    </aside>
  );
}
