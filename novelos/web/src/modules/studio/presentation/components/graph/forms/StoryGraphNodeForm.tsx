import { Save, X } from "lucide-react";
import type { StoryGraphNodeFormDraft } from "@/modules/studio/presentation/components/graph/forms/storyGraphFormSchema";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type BaseKey = "id" | "kind" | "subtype" | "label" | "status";

export function StoryGraphNodeForm({
  draft,
  kinds,
  creating,
  busy,
  onBaseChange,
  onDataChange,
  onSubmit,
  onCancel,
}: {
  draft: StoryGraphNodeFormDraft;
  kinds: string[];
  creating: boolean;
  busy: boolean;
  onBaseChange: (key: BaseKey, value: string) => void;
  onDataChange: (key: string, value: string | boolean) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { t } = useUiLanguage();
  return (
    <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <div className="grid gap-3 rounded-md border border-border bg-background p-3">
        <TextField label={t("ID nút", "Node ID")} value={draft.id} disabled={!creating} onChange={(value) => onBaseChange("id", value)} mono />
        <label className="grid gap-1.5 text-[11px] text-muted-foreground">
          {t("Loại nút", "Node type")}
          <input list="story-graph-kind-options" value={draft.kind} onChange={(event) => onBaseChange("kind", event.target.value)} className={inputClass()} />
          <datalist id="story-graph-kind-options">{kinds.map((kind) => <option key={kind} value={kind} />)}</datalist>
        </label>
        <TextField label={t("Loại phụ", "Subtype")} value={draft.subtype} onChange={(value) => onBaseChange("subtype", value)} />
        <TextField label={t("Nhãn hiển thị", "Display label")} value={draft.label} onChange={(value) => onBaseChange("label", value)} />
        <TextField label={t("Trạng thái", "Status")} value={draft.status} onChange={(value) => onBaseChange("status", value)} />
      </div>

      <div className="grid gap-4">
        {draft.dataFields.map((field) => (
          <label key={field.key} className="grid gap-1.5 text-[11px] text-muted-foreground">
            <span>{field.label} <code className="ml-1 text-[10px] text-muted-foreground/70">{field.key}</code></span>
            {field.kind === "boolean" ? (
              <span className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground">
                <input type="checkbox" checked={Boolean(field.raw)} onChange={(event) => onDataChange(field.key, event.target.checked)} className="accent-jade" />
                {field.raw ? t("Có", "Yes") : t("Không", "No")}
              </span>
            ) : field.kind === "textarea" || field.kind === "string-list" || field.kind === "number-list" || field.kind === "json" ? (
              <textarea
                value={String(field.raw)}
                rows={field.kind === "json" ? 7 : field.kind === "string-list" || field.kind === "number-list" ? 4 : 5}
                onChange={(event) => onDataChange(field.key, event.target.value)}
                className={inputClass("resize-y leading-5")}
              />
            ) : (
              <input
                type={field.kind === "number" ? "number" : "text"}
                value={String(field.raw)}
                onChange={(event) => onDataChange(field.key, event.target.value)}
                className={inputClass()}
              />
            )}
          </label>
        ))}
      </div>

      <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-border bg-card px-5 py-3">
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-md bg-jade px-3 py-2 text-xs font-semibold text-jade-foreground transition hover:opacity-85 disabled:opacity-40">
          <Save className="h-3.5 w-3.5" /> {busy ? t("Đang đồng bộ…", "Syncing…") : creating ? t("Tạo nút", "Create node") : t("Lưu nút", "Save node")}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground transition hover:bg-secondary disabled:opacity-40">
          <X className="h-3.5 w-3.5" /> {t("Hủy", "Cancel")}
        </button>
      </div>
    </form>
  );
}

function TextField({ label, value, onChange, disabled, mono }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean; mono?: boolean }) {
  return (
    <label className="grid gap-1.5 text-[11px] text-muted-foreground">
      {label}
      <input value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={inputClass(mono ? "font-mono" : "")} />
    </label>
  );
}

function inputClass(extra = "") {
  return "w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground outline-none transition-colors focus:border-jade focus-visible:ring-2 focus-visible:ring-jade/30 disabled:cursor-not-allowed disabled:opacity-45 " + extra;
}
