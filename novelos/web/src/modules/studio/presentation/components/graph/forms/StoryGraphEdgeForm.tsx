import { Link2, X } from "lucide-react";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryGraphEdgeFormDraft } from "@/modules/studio/presentation/hooks/useStoryGraphEditorController";
import { kindLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const EDGE_KINDS = [
  "references", "sequence_next", "outline_links_canon", "chapter_candidate_outline", "chapter_uses_outline",
  "chapter_uses_canon", "foreshadow_outline_placement", "foreshadow_outline_payoff",
  "foreshadow_chapter_placement", "foreshadow_chapter_payoff", "character_member_of_faction",
];

export function StoryGraphEdgeForm({
  draft,
  nodes,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: StoryGraphEdgeFormDraft;
  nodes: StoryGraphNode[];
  busy: boolean;
  onChange: (key: keyof StoryGraphEdgeFormDraft, value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const { t } = useUiLanguage();
  return (
    <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <EdgeTextField label={t("ID cạnh", "Edge ID")} value={draft.id} onChange={(value) => onChange("id", value)} mono />
      <label className="grid gap-1.5 text-[11px] text-muted-foreground">
        {t("Loại cạnh", "Edge type")}
        <input list="story-graph-edge-kind-options" value={draft.kind} onChange={(event) => onChange("kind", event.target.value)} className={inputClass()} />
        <datalist id="story-graph-edge-kind-options">{EDGE_KINDS.map((kind) => <option key={kind} value={kind} />)}</datalist>
      </label>
      <NodeSelect label={t("Nút nguồn", "Source node")} value={draft.from} nodes={nodes} onChange={(value) => onChange("from", value)} />
      <NodeSelect label={t("Nút đích", "Target node")} value={draft.to} nodes={nodes} onChange={(value) => onChange("to", value)} />
      <div className="grid grid-cols-2 gap-3">
        <EdgeTextField label={t("Phạm vi (không bắt buộc)", "Scope (optional)")} value={draft.scope} onChange={(value) => onChange("scope", value)} />
        <EdgeTextField label={t("Vai trò (không bắt buộc)", "Role (optional)")} value={draft.role} onChange={(value) => onChange("role", value)} />
      </div>
      <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-border bg-card px-5 py-3">
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-md bg-jade px-3 py-2 text-xs font-semibold text-jade-foreground transition hover:opacity-85 disabled:opacity-40">
          <Link2 className="h-3.5 w-3.5" /> {busy ? t("Đang đồng bộ…", "Syncing…") : t("Tạo cạnh", "Create edge")}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs text-muted-foreground transition hover:bg-secondary disabled:opacity-40">
          <X className="h-3.5 w-3.5" /> {t("Hủy", "Cancel")}
        </button>
      </div>
    </form>
  );
}

function NodeSelect({ label, value, nodes, onChange }: { label: string; value: string; nodes: StoryGraphNode[]; onChange: (value: string) => void }) {
  const { t } = useUiLanguage();
  return (
    <label className="grid gap-1.5 text-[11px] text-muted-foreground">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass()}>
        <option value="">{t("Chọn nút…", "Select node…")}</option>
        {nodes.map((node) => <option key={node.id} value={node.id}>{kindLabel(node.kind, t)} · {node.label || node.id}</option>)}
      </select>
    </label>
  );
}

function EdgeTextField({ label, value, onChange, mono }: { label: string; value: string; onChange: (value: string) => void; mono?: boolean }) {
  return <label className="grid gap-1.5 text-[11px] text-muted-foreground">{label}<input value={value} onChange={(event) => onChange(event.target.value)} className={inputClass(mono ? "font-mono" : "")} /></label>;
}

function inputClass(extra = "") {
  return "w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground outline-none transition-colors focus:border-jade focus-visible:ring-2 focus-visible:ring-jade/30 [&>option]:bg-card [&>option]:text-foreground " + extra;
}
