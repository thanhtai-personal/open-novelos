import {
  ArrowUpRight,
  ChevronRight,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useRouterState } from "@tanstack/react-router";
import { useHelpAssistant } from "@/modules/help-assistant/presentation/hooks/useHelpAssistant";
import { useSupportDrawerAi } from "@/modules/help-assistant/presentation/hooks/useSupportDrawerAi";
import { useSupportProjectScope } from "@/modules/help-assistant/presentation/hooks/useSupportProjectScope";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useHelpAssistantUi } from "@/modules/help-assistant/presentation/hooks/useHelpAssistantUi";
import { AssistantLauncherButton } from "@/modules/help-assistant/presentation/components/AssistantLauncherButton";
import { AssistantAnswerPanel } from "@/modules/help-assistant/presentation/components/AssistantAnswerPanel";
import { AssistantChatComposer } from "@/modules/help-assistant/presentation/components/AssistantChatComposer";

export function AppHelpAssistant() {
  const { language, t } = useUiLanguage();
  const routeHref = useRouterState({ select: (state) => state.location.href });
  const help = useHelpAssistant(language, routeHref);
  const scope = useSupportProjectScope();
  const assistant = useSupportDrawerAi({ ...scope, enabled: help.open });
  const ui = useHelpAssistantUi(help);

  return (
    <>
      <AssistantLauncherButton
        buttonRef={ui.buttonRef}
        floatingPosition={ui.floatingPosition}
        dragging={ui.dragging}
        onClick={ui.onLauncherClick}
        onPointerDown={ui.onPointerDown}
        onPointerMove={ui.onPointerMove}
        onPointerUp={ui.onPointerUp}
      />

      {help.presence.mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[95]"
            aria-hidden={!help.presence.visible}
          >
            <button
              type="button"
              aria-label={t("Đóng trợ lý", "Close assistant")}
              onClick={() => help.setOpen(false)}
              data-visible={help.presence.visible}
              className="novelos-overlay-backdrop absolute inset-0 bg-black/65"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="novelos-help-title"
              data-visible={help.presence.visible}
              className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex w-[min(96vw,31rem)] flex-col border-l border-jade/20"
            >
              <header className="border-b border-sidebar-border px-5 pb-4 pt-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-[.22em] text-jade/70">
                      <Sparkles className="h-3.5 w-3.5" />{" "}
                      {t("Trợ lý hướng dẫn", "Help assistant")}
                    </div>
                    <h2
                      id="novelos-help-title"
                      className="mt-1 text-lg font-semibold text-foreground"
                    >
                      {t(
                        "Bạn muốn làm gì trong NovelOS?",
                        "What would you like to do in NovelOS?",
                      )}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label={t("Đóng trợ lý", "Close assistant")}
                    onClick={() => help.setOpen(false)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-sidebar-border text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-jade/15 bg-jade/5 px-3 py-2 text-xs text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-jade" />
                  {t(
                    assistant.activeProvider
                      ? "Chat chỉ gửi tin nhắn và lịch sử hội thoại · không tự đính kèm source truyện"
                      : "FAQ chạy cục bộ · không gửi source truyện ra ngoài",
                    assistant.activeProvider
                      ? "Chat sends only your message and conversation history · story source is not attached"
                      : "Local FAQ · no story source is sent outside",
                  )}
                </div>
                <div
                  role="tablist"
                  aria-label={t("Các trợ lý", "Assistants")}
                  className="mt-3 flex gap-1 overflow-x-auto border-b border-sidebar-border"
                >
                  {assistant.tabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={assistant.active === tab.key}
                      onClick={() => assistant.setActive(tab.key)}
                      className={`shrink-0 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                        assistant.active === tab.key
                          ? "border-jade text-jade"
                          : "border-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t(tab.label, tab.labelEn)}
                    </button>
                  ))}
                </div>
                {assistant.active === "guide" && (
                  <label className="mt-3 flex items-center gap-2 rounded-lg border border-input bg-background/60 px-3 py-2.5 focus-within:border-jade/40">
                    <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <input
                      value={help.query}
                      onChange={(event) => help.setQuery(event.target.value)}
                      placeholder={t(
                        "Tìm: viết chương, đồng bộ, Canon…",
                        "Search: write a chapter, sync, Canon…",
                      )}
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                    />
                  </label>
                )}
              </header>

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                  {assistant.active === "guide" &&
                    (help.results.length ? (
                      <div className="grid gap-1.5">
                        {help.results.map((faq) => (
                          <button
                            key={faq.id}
                            type="button"
                            aria-expanded={
                              ui.answerFaq?.id === faq.id && ui.answerOpen
                            }
                            aria-controls="novelos-help-answer"
                            onClick={() => ui.selectAnswer(faq)}
                            className={`group flex items-center gap-3 rounded-lg border px-3 py-3 text-left transition-[background-color,border-color,transform] duration-200 hover:translate-x-0.5 ${
                              help.selected?.id === faq.id
                                ? "border-jade/30 bg-jade/10"
                                : "border-transparent hover:border-sidebar-border hover:bg-sidebar-accent/60"
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-[10px] uppercase tracking-wider text-jade/55">
                                {faq.category[language]}
                              </span>
                              <span className="mt-1 block text-sm leading-5 text-foreground/90">
                                {faq.question[language]}
                              </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="grid min-h-48 place-items-center px-6 text-center text-sm leading-6 text-muted-foreground">
                        {t(
                          "Chưa có hướng dẫn phù hợp. Thử từ khóa ngắn hơn như “chương”, “Cloud” hoặc “Canon”.",
                          "No matching guide yet. Try a shorter term such as “chapter”, “Cloud”, or “Canon”.",
                        )}
                      </div>
                    ))}

                  {assistant.activeProvider && (
                    <section role="tabpanel" className="grid gap-3">
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>
                          {assistant.activeProvider === "openai"
                            ? "OpenAI"
                            : "Anthropic"}{" "}
                          · {assistant.providerModel}
                        </span>
                        <span className="rounded border border-jade/20 bg-jade/5 px-2 py-1 text-[10px] text-jade">
                          {t(
                            "BYOK · không trừ credit NovelOS",
                            "BYOK · no NovelOS credits",
                          )}
                        </span>
                      </div>
                      {assistant.credentialStatusLoading && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          {t(
                            "Đang kiểm tra API key đã lưu…",
                            "Checking saved API key…",
                          )}
                        </div>
                      )}
                      {!assistant.credentialStatusLoading &&
                        !assistant.providerConfigured && (
                          <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-xs leading-5 text-muted-foreground">
                            {t(
                              "Chưa có API key cho provider này. Thêm key trong Cấu hình AI của project để bắt đầu chat.",
                              "This provider has no API key. Add one in this project's AI configuration to start chatting.",
                            )}
                            {scope.aiConfigHref && (
                              <a
                                href={scope.aiConfigHref}
                                className="ml-1 inline-flex items-center gap-1 font-medium text-amber-100 underline underline-offset-2"
                              >
                                {t("Mở Cấu hình AI", "Open AI configuration")}
                                <ArrowUpRight className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                      <div
                        aria-live="polite"
                        aria-label={t("Lịch sử chat", "Chat history")}
                        className="grid min-h-48 gap-3 rounded-lg border border-sidebar-border bg-background/35 p-3"
                      >
                        {!assistant.currentHistory.length ? (
                          <div className="grid place-items-center text-center text-sm text-muted-foreground">
                            <div>
                              <Sparkles className="mx-auto mb-2 h-5 w-5 text-jade" />
                              {t(
                                "Giao nhiệm vụ đầu tiên cho trợ lý này.",
                                "Give this assistant its first task.",
                              )}
                            </div>
                          </div>
                        ) : (
                          assistant.currentHistory.map((row, index) => (
                            <div
                              key={`${row.role}-${index}`}
                              className={`max-w-[90%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm leading-6 ${
                                row.role === "user"
                                  ? "ml-auto bg-indigo-300/10 text-slate-100"
                                  : "mr-auto border border-sidebar-border bg-card text-muted-foreground"
                              }`}
                            >
                              {row.text}
                            </div>
                          ))
                        )}
                        {assistant.sending && (
                          <div className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t("Đang chờ phản hồi…", "Waiting for response…")}
                          </div>
                        )}
                      </div>
                      {assistant.chatError && (
                        <p
                          role="alert"
                          className="rounded border border-red-300/20 bg-red-300/5 px-3 py-2 text-xs text-red-200"
                        >
                          {assistant.chatError}
                        </p>
                      )}
                    </section>
                  )}

                </div>

                {assistant.active === "guide" && (
                  <AssistantAnswerPanel
                    answerFaq={ui.answerFaq}
                    answerOpen={ui.answerOpen}
                    onClose={ui.closeAnswer}
                    onTransitionEnd={(event) => {
                      if (
                        event.target === event.currentTarget &&
                        event.propertyName === "grid-template-rows" &&
                        !ui.answerOpen
                      ) {
                        ui.finishClosingAnswer();
                      }
                    }}
                  />
                )}
                <AssistantChatComposer assistant={assistant} />
              </div>
            </aside>
          </div>,
          document.body,
        )}
    </>
  );
}
