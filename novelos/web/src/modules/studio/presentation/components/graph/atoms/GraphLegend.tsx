function LegendSwatch({ className, label }: { className: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm border ${className}`} />{label}</span>;
}

export function GraphLegend() {
  const { t } = useUiLanguage();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-card px-4 py-2.5 text-[11px] text-muted-foreground">
      <LegendSwatch className="border-jade/45 bg-jade/10" label={t("Dàn ý · lớn nhất", "Outline · largest")} />
      <LegendSwatch className="border-info/45 bg-info/10" label={t("Chương · nhỏ hơn", "Chapter · smaller")} />
      <LegendSwatch className="border-indigo-ink/45 bg-indigo-ink/10" label={t("Phục bút · màu riêng", "Foreshadowing · distinct color")} />
      <LegendSwatch className="border-border bg-muted" label={t("Tàng Thư Các / nhân vật / thế giới", "Canon / characters / world")} />
      <span className="ml-auto hidden text-muted-foreground sm:inline">{t("Kéo để di chuyển · cuộn để thu phóng · bấm một mục để xem chi tiết", "Drag to pan · scroll to zoom · select an entry for details")}</span>
    </div>
  );
}
import { useUiLanguage } from "@/shared/i18n/ui-language";
