import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function StoryGraphNodeActions({ onEdit, onCreate, onConnect, onDelete, disabled }: {
  onEdit: () => void;
  onCreate: () => void;
  onConnect: () => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const { t } = useUiLanguage();
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Action icon={<Pencil />} label={t("Chỉnh sửa", "Edit")} onClick={onEdit} disabled={disabled} />
      <Action icon={<Plus />} label={t("Thêm nút", "Add node")} onClick={onCreate} disabled={disabled} />
      <Action icon={<Link2 />} label={t("Tạo cạnh", "Add edge")} onClick={onConnect} disabled={disabled} />
      <Action icon={<Trash2 />} label={t("Xóa nút", "Delete node")} onClick={onDelete} disabled={disabled} danger />
    </div>
  );
}

function Action({ icon, label, onClick, disabled, danger }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={(danger ? "border-destructive/25 text-destructive hover:bg-destructive/8 " : "border-border text-muted-foreground hover:border-jade/25 hover:bg-jade/5 hover:text-jade ") + "inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-[11px] transition disabled:opacity-40"}>
      <span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>{label}
    </button>
  );
}
