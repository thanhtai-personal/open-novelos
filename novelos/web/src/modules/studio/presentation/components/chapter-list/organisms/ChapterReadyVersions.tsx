import type { ChapterRegistryVersion } from "@/modules/studio/domain/chapter-registry.types";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate, formatUiNumber } from "@/shared/i18n/formatters";

export function ChapterReadyVersions({
  versions,
}: {
  versions: ChapterRegistryVersion[];
}) {
  const { language, t } = useUiLanguage();
  if (!versions.length) return null;

  return (
    <section className="border-y border-border/70 py-4">
      <div className="mb-3 flex items-center gap-2">
        <div className="text-sm font-semibold text-slate-200">{t("Bản chốt danh sách chương", "Chapter-list snapshots")}</div>
        <InstructionView
          title={t("Bản chốt chỉ để đối chiếu", "Snapshots are for comparison only")}
          tooltip={t("Danh sách chương không có trạng thái đang dùng. Mọi chương trong danh sách Nháp đều có thể mở để soạn.", "The chapter list has no active state. Any chapter in the Draft list can be opened for writing.")}
          label={t("Quy tắc", "Rules")}
          tone="info"
        >
          <div className="grid gap-3">
            <p>{t("Đây chỉ là các ảnh chụp cấu trúc danh sách chương để đối chiếu lịch sử.", "These are snapshots of chapter-list structure for historical comparison only.")}</p>
            <p>{t("Chúng không khóa hay mở quyền viết và không có trạng thái “đang dùng”. Trạng thái Đang dùng chỉ thuộc phiên bản nội dung chương khi đăng web.", "They neither lock nor unlock writing and have no “in use” state. Active applies only to chapter-content versions published to the web.")}</p>
          </div>
        </InstructionView>
      </div>
      <div className="grid border-t border-border/70 sm:grid-cols-2 xl:grid-cols-3">
        {versions.map((version) => (
          <div
            key={version.id}
            className={`border-b border-l-2 p-3 ${
              version.stale
                ? "border-b-border/70 border-l-amber-400/40 bg-amber-400/5"
                : "border-b-border/70 border-l-slate-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-200">{version.id}</span>
              {version.stale
                ? <span className="font-mono text-[10px] uppercase tracking-wider text-amber-200">{t("Nguồn cũ", "Stale source")}</span>
                : <span className="text-[11px] text-slate-600">{t("Bản chốt", "Snapshot")}</span>}
            </div>
            <div className="mt-1 text-xs text-slate-500">{formatUiNumber(version.rowCount, language)} {t("chương", "chapters")} · {formatUiDate(version.createdAt, language)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
