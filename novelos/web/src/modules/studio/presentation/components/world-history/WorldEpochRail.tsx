import { CircleDot, Clock3 } from "lucide-react";
import type { WorldHistoryEpoch } from "@/modules/studio/presentation/utils/worldHistoryProjection.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function WorldEpochRail({
  epochs,
  activeId,
  currentId,
  onSelect,
}: {
  epochs: WorldHistoryEpoch[];
  activeId: string | null;
  currentId: string | null;
  onSelect: (epochId: string) => void;
}) {
  const { t } = useUiLanguage();
  return (
    <aside className="world-epoch-rail" aria-label={t("Chuỗi đại kỷ nguyên", "Epoch sequence")}>
      <header>
        <span><Clock3 className="h-4 w-4" /> {t("Biên niên", "Chronicle")}</span>
        <strong>{epochs.length} {t("kỷ nguyên", "epochs")}</strong>
      </header>
      <ol>
        {epochs.map((epoch, index) => {
          const active = epoch.id === activeId;
          const current = epoch.id === currentId;
          return (
            <li key={epoch.id}>
              <button
                type="button"
                data-active={active}
                data-current={current}
                aria-current={active ? "step" : undefined}
                onClick={() => onSelect(epoch.id)}
              >
                <span className="world-epoch-marker">
                  {current ? <CircleDot className="h-4 w-4" /> : String(epoch.order ?? index + 1).padStart(2, "0")}
                </span>
                <span className="world-epoch-copy">
                  <strong>{epoch.label}</strong>
                  <small>
                    {current ? t("Kỷ nguyên hiện tại", "Current epoch") : t(`Mốc ${epoch.order ?? index + 1}`, `Milestone ${epoch.order ?? index + 1}`)}
                    {epoch.events.length ? ` · ${epoch.events.length} ${t("sự kiện", "events")}` : ""}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
