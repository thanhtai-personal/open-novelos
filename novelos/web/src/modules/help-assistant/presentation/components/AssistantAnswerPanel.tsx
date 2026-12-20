import { X } from "lucide-react";
import type { TransitionEventHandler } from "react";
import type { useHelpAssistant } from "@/modules/help-assistant/presentation/hooks/useHelpAssistant";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type HelpState = ReturnType<typeof useHelpAssistant>;

export function AssistantAnswerPanel({
  answerFaq,
  answerOpen,
  onClose,
  onTransitionEnd,
}: {
  answerFaq: HelpState["selected"];
  answerOpen: boolean;
  onClose: () => void;
  onTransitionEnd: TransitionEventHandler<HTMLDivElement>;
}) {
  const { language, t } = useUiLanguage();
  return (
    <div
      id="novelos-help-answer"
      aria-hidden={!answerOpen}
      className={`grid shrink-0 transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${answerOpen && answerFaq ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      onTransitionEnd={onTransitionEnd}
    >
      <div className="min-h-0 overflow-hidden">
        {answerFaq && (
          <section
            className={`border-t border-jade/15 bg-background/95 px-5 py-4 transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${answerOpen ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[.18em] text-amber-200/70">
                  {t("Câu trả lời", "Answer")}
                </div>
                <h3 className="mt-1 text-sm font-semibold text-foreground">
                  {answerFaq.question[language]}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t("Đóng câu trả lời", "Close answer")}
                onClick={onClose}
                className="-mr-2 -mt-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-foreground/75">
              {answerFaq.answer[language]}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
