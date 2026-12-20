import { Box, Layers3, Orbit } from "lucide-react";
import type { WorldHistoryTier } from "@/modules/studio/presentation/utils/worldHistoryProjection.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function WorldTierStrip({
  tiers,
  selectedTierId,
  onSelect,
}: {
  tiers: WorldHistoryTier[];
  selectedTierId: string | null;
  onSelect: (tierId: string | null) => void;
}) {
  const { t } = useUiLanguage();
  return (
    <section aria-label={t("Các cấp thế giới", "World tiers")} className="world-tier-strip">
      <button
        type="button"
        data-active={selectedTierId === null}
        onClick={() => onSelect(null)}
        className="world-tier-card world-tier-card-all"
      >
        <span className="world-tier-dimension"><Orbit className="h-4 w-4" /> {t("Toàn sử", "All history")}</span>
        <strong>{t("Tất cả đại kỷ nguyên", "All epochs")}</strong>
        <small>{t("Không giới hạn theo chiều không gian", "No dimensional limit")}</small>
      </button>
      {tiers.map((tier) => (
        <button
          key={tier.id}
          type="button"
          data-active={selectedTierId === tier.id}
          data-dimension={tier.dimension ?? "unknown"}
          onClick={() => onSelect(tier.id)}
          className="world-tier-card"
        >
          <span className="world-tier-dimension">
            {tier.dimension === 3 ? <Box className="h-4 w-4" /> : <Layers3 className="h-4 w-4" />}
            {tier.dimension ? `${tier.dimension}D` : "?D"}
          </span>
          <strong>{tier.label}</strong>
          <small>{tier.epochIds.length} {t("kỷ nguyên", "epochs")} · {tier.capabilityIds.length} {t("năng lực liên hệ", "linked capabilities")}</small>
        </button>
      ))}
    </section>
  );
}
