import type { AiRequestUsage } from "@/modules/studio/domain/ai-jobs.types";
import { formatUiDecimal, formatUiNumber } from "@/shared/i18n/formatters";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import { useUiLanguage } from "@/shared/i18n/ui-language";

function shortModel(model?: string | null) {
  if (!model) return "AI";
  if (model.includes("EVA-Qwen2.5")) return "EVA 14B";
  if (model.includes("HighIQ")) return "HighIQ 9B";
  if (model.includes("inkos")) return "InkOS 9B";
  return model.length > 24 ? `${model.slice(0, 21)}…` : model;
}

export function formatUsageNumber(value?: number | null, language: UiLanguage = "vi") {
  return formatUiNumber(value, language);
}

export function formatUsageDuration(ms?: number | null) {
  return ms == null ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

export function AiUsageBar({ usage }: { usage: AiRequestUsage }) {
  const { language, t } = useUiLanguage();
  const percent = usage.contextPercent ?? 0;
  const tone = percent >= 90 ? "bg-red-400" : percent >= 80 ? "bg-amber-300" : "bg-emerald-400";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        <span>{usage.stage} · {shortModel(usage.model)}</span>
        <span>{usage.contextPercent == null ? "—" : `${formatUiDecimal(usage.contextPercent, language)}%`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground/70">
        {formatUsageNumber(usage.contextUsedTokens, language)} / {formatUsageNumber(usage.contextWindowTokens, language)} {t("token", "tokens")}
      </div>
    </div>
  );
}
