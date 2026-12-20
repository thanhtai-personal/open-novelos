import { Link2, Plus, Trash2, Unlink } from "lucide-react";
import {
  addOutlineUnit,
  addOutlineUnitReference,
  removeOutlineUnit,
  removeOutlineUnitReference,
  updateOutlineUnitReference,
  updateOutlineUnit,
} from "@/modules/cloud-workspace/domain/cloud-outline-unit-editor.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type OutlineUnit = {
  stableId: string;
  type: string;
  title: string;
  order: number;
  parentId: string | null;
  summary?: string;
  references?: Array<{ type: string; id: string }>;
  [key: string]: unknown;
};

export function CloudOutlineUnitsEditor({
  units,
  error,
  disabled,
  onChange,
}: {
  units: OutlineUnit[];
  error: string | null;
  disabled: boolean;
  onChange: (units: OutlineUnit[]) => void;
}) {
  const { t } = useUiLanguage();
  const sortedUnits = [...units].sort(
    (left, right) => left.order - right.order || left.stableId.localeCompare(right.stableId),
  );

  return (
    <section className="mt-4 grid gap-4 rounded-2xl border border-indigo-ink/25 bg-gradient-to-b from-indigo-ink/8 to-transparent p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <span aria-hidden="true" className="h-4 w-1 rounded-full bg-indigo-ink" />
            {t("Cấu trúc dàn ý", "Outline structure")}
          </h4>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t(
              "Mỗi unit là một node riêng. Giữ nguyên ID khi sửa; quan hệ cha và thứ tự được lưu cùng Cloud document.",
              "Each unit is its own node. Keep its ID when editing; parent relationships and order are saved with the Cloud document.",
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || units.length >= 500}
          onClick={() => onChange(addOutlineUnit(units) as OutlineUnit[])}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/70 bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {t("Thêm unit", "Add unit")}
        </button>
      </div>

      <div className="grid gap-3">
        {sortedUnits.map((unit) => (
          <fieldset key={unit.stableId} className="relative grid gap-3 rounded-xl border border-border border-l-[3px] border-l-indigo-ink/60 bg-card p-3 pt-2 shadow-sm transition-colors focus-within:border-l-primary sm:p-4 sm:pt-2.5">
            <legend className="rounded-full border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{t("ID ổn định", "Stable ID")}: {unit.stableId || t("Chưa có ID", "Missing ID")}</legend>
            <div className="grid gap-2 sm:grid-cols-[minmax(12rem,2fr)_5.5rem]">
              <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                {t("Tiêu đề", "Title")}
                <input
                  value={unit.title}
                  maxLength={300}
                  disabled={disabled}
                  onChange={(event) => onChange(updateOutlineUnit(units, unit.stableId, { title: event.target.value }) as OutlineUnit[])}
                  className="h-9 min-w-0 rounded-lg border border-border bg-input px-2.5 text-sm font-normal text-foreground"
                />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                {t("Thứ tự", "Order")}
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={unit.order}
                  disabled={disabled}
                  onChange={(event) => onChange(updateOutlineUnit(units, unit.stableId, { order: Number(event.target.value) }) as OutlineUnit[])}
                  className="h-9 min-w-0 rounded-lg border border-border bg-input px-2.5 text-sm font-normal text-foreground"
                />
              </label>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(8rem,1fr)_minmax(10rem,1fr)_auto]">
              <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                {t("Loại unit", "Unit type")}
                <input
                  value={unit.type}
                  maxLength={40}
                  disabled={disabled}
                  onChange={(event) => onChange(updateOutlineUnit(units, unit.stableId, { type: event.target.value }) as OutlineUnit[])}
                  className="h-9 min-w-0 rounded-lg border border-border bg-input px-2.5 text-sm font-normal text-foreground"
                />
              </label>
              <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                {t("Unit cha", "Parent unit")}
                <select
                  value={unit.parentId ?? ""}
                  disabled={disabled}
                  onChange={(event) => onChange(updateOutlineUnit(units, unit.stableId, { parentId: event.target.value || null }) as OutlineUnit[])}
                  className="h-9 min-w-0 rounded-lg border border-border bg-input px-2.5 text-sm font-normal text-foreground"
                >
                  <option value="">{t("Không có · cấp gốc", "None · root level")}</option>
                  {sortedUnits.filter((candidate) => candidate.stableId !== unit.stableId).map((candidate) => (
                    <option key={candidate.stableId} value={candidate.stableId}>
                      {candidate.title || candidate.stableId}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                aria-label={t(`Xóa unit ${unit.title || unit.stableId}`, `Remove unit ${unit.title || unit.stableId}`)}
                title={t("Xóa unit", "Remove unit")}
                disabled={disabled}
                onClick={() => onChange(removeOutlineUnit(units, unit.stableId) as OutlineUnit[])}
                className="mt-auto grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
              {t("Tóm tắt", "Summary")}
              <textarea
                value={typeof unit.summary === "string" ? unit.summary : ""}
                disabled={disabled}
                onChange={(event) => onChange(updateOutlineUnit(units, unit.stableId, { summary: event.target.value }) as OutlineUnit[])}
                rows={2}
                className="min-w-0 resize-y rounded-lg border border-border bg-input px-2.5 py-2 text-sm font-normal leading-6 text-foreground"
              />
            </label>
            <div className="grid gap-2 rounded-lg border border-dashed border-border bg-secondary/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Link2 className="h-3 w-3" /> {t("Tham chiếu node", "Node references")}
                </span>
                <button
                  type="button"
                  disabled={disabled || (unit.references?.length ?? 0) >= 100}
                  onClick={() => onChange(addOutlineUnitReference(units, unit.stableId) as OutlineUnit[])}
                  className="rounded-lg border border-indigo-ink/30 bg-indigo-ink/10 px-2.5 py-1 text-[11px] font-medium text-indigo-ink transition-colors hover:bg-indigo-ink/16 disabled:opacity-50"
                >
                  {t("Thêm tham chiếu", "Add reference")}
                </button>
              </div>
              {(unit.references ?? []).map((reference, index) => (
                <div key={`${unit.stableId}-reference-${index}`} className="grid gap-2 sm:grid-cols-[minmax(7rem,0.8fr)_minmax(10rem,1.5fr)_auto]">
                  <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                    {t("Loại quan hệ", "Relation type")}
                    <input
                      value={reference.type}
                      maxLength={40}
                      disabled={disabled}
                      onChange={(event) => onChange(updateOutlineUnitReference(units, unit.stableId, index, { type: event.target.value }) as OutlineUnit[])}
                      className="h-8 min-w-0 rounded-lg border border-border bg-input px-2.5 text-xs font-normal text-foreground"
                    />
                  </label>
                  <label className="grid gap-1 text-[11px] font-medium text-muted-foreground">
                    {t("ID node đích", "Target node ID")}
                    <input
                      value={reference.id}
                      maxLength={300}
                      disabled={disabled}
                      onChange={(event) => onChange(updateOutlineUnitReference(units, unit.stableId, index, { id: event.target.value }) as OutlineUnit[])}
                      className="h-8 min-w-0 rounded-lg border border-border bg-input px-2.5 font-mono text-xs font-normal text-foreground"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={t(`Xóa tham chiếu ${index + 1} của ${unit.title || unit.stableId}`, `Remove reference ${index + 1} from ${unit.title || unit.stableId}`)}
                    disabled={disabled}
                    onClick={() => onChange(removeOutlineUnitReference(units, unit.stableId, index) as OutlineUnit[])}
                    className="mt-auto grid h-8 w-8 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {!unit.references?.length ? (
                <p className="text-[11px] text-muted-foreground">{t("Chưa có tham chiếu.", "No references yet.")}</p>
              ) : null}
            </div>
          </fieldset>
        ))}
        {!sortedUnits.length ? (
          <p className="rounded-xl border border-dashed border-indigo-ink/35 bg-indigo-ink/5 p-6 text-center text-sm text-muted-foreground">
            {t("Chưa có unit. Thêm unit đầu tiên để bắt đầu dàn ý.", "No units yet. Add the first unit to begin the outline.")}
          </p>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </section>
  );
}
