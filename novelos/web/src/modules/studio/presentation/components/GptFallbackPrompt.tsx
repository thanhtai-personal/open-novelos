import { Check, Copy, X } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useGptFallbackPrompt } from "@/modules/studio/presentation/hooks/useGptFallbackPrompt";

export function GptFallbackPrompt({
  prompt,
  onClose,
}: {
  prompt: string;
  onClose: () => void;
}) {
  const { t } = useUiLanguage();
  const { copied, copy } = useGptFallbackPrompt(prompt);

  return (
    <section className="rounded-lg border border-amber-300/25 bg-amber-300/5 p-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-amber-100">
            {t("AI chưa sẵn sàng · câu lệnh để dùng với GPT", "AI unavailable · prompt for GPT")}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("NovelOS không cản trở luồng làm việc. Hãy sao chép câu lệnh, thực hiện với GPT rồi đưa kết quả về qua quy trình phù hợp.", "NovelOS keeps the workflow open. Copy this prompt, work with GPT, then bring the result back through the appropriate workflow.")}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-2 rounded-md border border-amber-200/25 px-3 py-2 text-xs text-amber-100">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? t("Đã sao chép", "Copied") : t("Sao chép câu lệnh", "Copy prompt")}
          </button>
          <button type="button" onClick={onClose} aria-label={t("Đóng câu lệnh", "Close prompt")} className="rounded-md border border-border p-2 text-muted-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <textarea readOnly value={prompt} rows={9} className="mt-3 w-full resize-y rounded-md border border-border bg-background/70 p-3 font-mono text-xs leading-5 text-foreground" />
    </section>
  );
}
