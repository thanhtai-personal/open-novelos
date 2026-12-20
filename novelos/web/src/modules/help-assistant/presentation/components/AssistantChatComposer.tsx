import { Loader2, Send } from "lucide-react";
import type { useSupportDrawerAi } from "@/modules/help-assistant/presentation/hooks/useSupportDrawerAi";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type AssistantState = ReturnType<typeof useSupportDrawerAi>;

export function AssistantChatComposer({
  assistant,
}: {
  assistant: AssistantState;
}) {
  const { t } = useUiLanguage();
  if (!assistant.activeProvider) return null;
  return (
    <footer className="border-t border-sidebar-border bg-background/95 px-4 py-3">
      <form
        onSubmit={(event) => void assistant.sendMessage(event)}
        className="flex items-end gap-2"
      >
        <textarea
          value={assistant.message}
          onChange={(event) => assistant.setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          rows={2}
          maxLength={20_000}
          placeholder={t(
            "Nhập nhiệm vụ cho trợ lý…",
            "Give the assistant a task…",
          )}
          className="min-h-11 min-w-0 flex-1 resize-y rounded border border-input bg-background px-3 py-2 text-sm outline-none focus:border-jade"
        />
        <button
          type="submit"
          disabled={
            assistant.sending ||
            assistant.credentialStatusLoading ||
            !assistant.message.trim()
          }
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
        >
          {assistant.sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">{t("Gửi", "Send")}</span>
        </button>
      </form>
      <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
        {t(
          "Enter để gửi · Shift+Enter để xuống dòng · lịch sử được lưu trong sessionStorage tới khi đăng xuất.",
          "Enter to send · Shift+Enter for a new line · chat history stays in sessionStorage until sign-out.",
        )}
      </p>
    </footer>
  );
}
