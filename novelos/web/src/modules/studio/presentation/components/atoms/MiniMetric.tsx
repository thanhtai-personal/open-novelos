import { formatUiNumber } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function MiniMetric({ label, value }: { label: string; value: number }) {
  const { language } = useUiLanguage();
  return (
    <div className="min-w-20 border-l border-slate-800 px-3 py-1 text-center first:border-l-0">
      <div className="text-lg font-semibold text-slate-200">{formatUiNumber(value, language)}</div>
      <div className="text-[11px] uppercase tracking-[.12em] text-slate-600">{label}</div>
    </div>
  );
}
