import { GitBranch, List } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export type StoryGraphDisplayMode = "graph" | "list";

export function GraphViewModeSwitch({
  mode,
  onChange,
}: {
  mode: StoryGraphDisplayMode;
  onChange: (mode: StoryGraphDisplayMode) => void;
}) {
  const { t } = useUiLanguage();
  return (
    <div className="flex h-10 shrink-0 items-center rounded-md border border-border bg-card p-1">
      <button
        type="button"
        onClick={() => onChange("graph")}
        aria-pressed={mode === "graph"}
        className={`inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs transition-colors sm:gap-1.5 sm:px-3 ${mode === "graph" ? "bg-jade/10 text-jade" : "text-muted-foreground hover:text-foreground"}`}
      >
        <GitBranch className="h-3.5 w-3.5" /> {t("Sơ đồ", "Map")}
      </button>
      <button
        type="button"
        onClick={() => onChange("list")}
        aria-pressed={mode === "list"}
        className={`inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs transition-colors sm:gap-1.5 sm:px-3 ${mode === "list" ? "bg-jade/10 text-jade" : "text-muted-foreground hover:text-foreground"}`}
      >
        <List className="h-3.5 w-3.5" /> {t("Danh sách", "List")}
      </button>
    </div>
  );
}
