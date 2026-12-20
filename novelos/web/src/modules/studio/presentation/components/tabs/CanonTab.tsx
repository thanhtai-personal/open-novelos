import { Activity, BarChart3, BookOpenText, GitBranch, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useState } from "react";
import { useCanonCharacterSync } from "@/modules/studio/presentation/hooks/useCanonCharacterSync";
import type { JsonObject } from "@/modules/studio/domain/studio.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { sourceOf, textOf } from "@/modules/studio/presentation/utils/studio-formatters";
import { EmptyState, FilePreviewBlock, FlowRow, Metric, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { CharacterProjectionInspector } from "@/modules/studio/presentation/components/CharacterProjectionInspector";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";

type DetailMode = "projection" | "source";

function CharacterCard({ row, selected, onSelect, onOpen, onSync, syncing }: { row: JsonObject; selected: boolean; onSelect: () => void; onOpen: (path: string) => void; onSync: (name: string) => void; syncing: boolean }) {
  const { t } = useUiLanguage();
  const name = textOf(row, "name") || t("Nhân vật chưa đặt tên", "Unnamed character");
  const source = sourceOf(row);
  const aliases = Array.isArray(row.aliases) ? row.aliases.map(String) : [];
  return (
    <div className={`border-b border-border px-1 py-3 transition-colors last:border-b-0 ${selected ? "bg-jade/[.06]" : "hover:bg-jade/[.035]"}`}>
      <div className="flex items-start justify-between gap-3">
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          <div className={`font-medium ${selected ? "text-jade" : "text-slate-200"}`}>{name}</div>
          {aliases.length > 0 && <div className="mt-1 text-xs text-slate-500">{t("Tên khác", "Aliases")}: {aliases.join(", ")}</div>}
        </button>
        <div className="flex items-center gap-2"><button type="button" onClick={() => onSync(name)} disabled={syncing} aria-label={t("Cập nhật nhân vật này theo chính văn mới nhất (tốn điểm AI)", "Refresh this character from the latest manuscript (uses AI credits)")} title={t("Cập nhật theo chính văn — tốn điểm AI", "Refresh from manuscript — uses AI credits")} className="grid h-11 w-11 place-items-center rounded-md border border-border text-muted-foreground hover:border-jade/30 hover:text-jade disabled:opacity-40">{syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}</button></div>
      </div>
      <button type="button" onClick={onSelect} className="mt-3 grid w-full gap-1 text-left text-xs text-slate-500">
        <span>{t("Tu vi", "Cultivation")}: <span className="text-slate-300">{textOf(row, "cultivation") || t("Chưa suy ra", "Not inferred")}</span></span>
        <span>{t("Vị trí", "Location")}: <span className="text-slate-300">{textOf(row, "location") || t("Chưa suy ra", "Not inferred")}</span></span>
        <span className="mt-1 font-medium text-jade/80">{t("Xem chi tiết nhân vật →", "View character detail →")}</span>
      </button>
      {source.path && <button onClick={() => onOpen(source.path)} className="mt-3 block max-w-full truncate text-left text-xs font-medium text-indigo-300 hover:text-indigo-200">{t("Mở nguồn hồ sơ", "Open profile source")}</button>}
    </div>
  );
}

export function CanonTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const [detailOpen, setDetailOpen] = useState(false);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [selectedCharacter, setSelectedCharacter] = useState<JsonObject | null>(null);
  const [detailMode, setDetailMode] = useState<DetailMode>("projection");
  const [visibleCount, setVisibleCount] = useState(50);
  const { data, characters, characterQuery, setCharacterQuery, preview, openFile, reload } = studio;
  const sync = useCanonCharacterSync(data?.project.id ?? "", reload, {
    aiReady: studio.aiReady,
    remoteProjectId: data?.cloudSync.remoteProjectId,
  });
  if (!data) return null;
  const currentState = data.inspector.currentState;
  const selectCharacter = (row: JsonObject) => {
    setSelectedCharacter(row);
    setDetailMode("projection");
    setDetailOpen(true);
  };
  const openCharacterSource = (path: string) => {
    setDetailMode("source");
    setDetailOpen(true);
    void openFile({ path }, "source");
  };

  return (
    <div className="grid gap-4">
      <div>
        <EditorialPageHeader
          compact
          eyebrow={t("Dữ liệu đã duyệt · Nguồn chuẩn của truyện", "Approved data · Story reference")}
          title={t("Tàng Thư Các", "Library Pavilion")}
          description={t(`${data.storyGraph.counts.canonLikeNodes || data.source.fileCount} thực thể được đối chiếu với nguồn hiện hành. Hồ sơ chứa dữ liệu đã duyệt hoặc dữ liệu suy ra; bản chiếu theo chương cho biết trạng thái nhân vật tại từng thời điểm đã viết.`, `${data.storyGraph.counts.canonLikeNodes || data.source.fileCount} entities are checked against current source. Profiles describe Canon/inferred identity; chapter projections show character state at each written point.`)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">
          {data.inspector.characters.length} {t("nhân vật", "characters")} · {data.inspector.timeline.length} {t("mốc thời gian", "timeline events")} · {data.inspector.foreshadowing.length} {t("phục bút", "foreshadowing")} · {t("đã chốt đến Chương", "settled through Chapter")} {Number(currentState.lastCompletedChapter ?? 0)}
        </span>
        <SecondaryDrawerButton label={t("Chỉ số Tàng Thư Các", "Library Pavilion metrics")} icon={<BarChart3 className="h-4 w-4" />} onClick={() => setMetricsOpen(true)} />
      </div>
      <StudioSecondaryDrawer open={metricsOpen} title={t("Chỉ số Tàng Thư Các", "Library Pavilion metrics")} onClose={() => setMetricsOpen(false)}>
      <section className="grid grid-cols-2 gap-3">
        <Metric icon={<BookOpenText className="h-4 w-4" />} label={t("Nhân vật đã suy ra", "Inferred characters")} value={String(data.inspector.characters.length)} />
        <Metric icon={<Activity className="h-4 w-4" />} label={t("Mốc thời gian", "Timeline events")} value={String(data.inspector.timeline.length)} />
        <Metric icon={<Sparkles className="h-4 w-4" />} label={t("Phục bút", "Foreshadowing")} value={String(data.inspector.foreshadowing.length)} />
        <Metric icon={<GitBranch className="h-4 w-4" />} label={t("Chương đã chốt", "Settled chapters")} value={String(Number(currentState.lastCompletedChapter ?? 0))} sub={t("Trạng thái chính văn, không phải số lượng canon", "Manuscript state, not canon item count")} />
      </section>
      </StudioSecondaryDrawer>
      <div>
          <Panel title={`${t("Nhân vật", "Characters")} (${characters.length}/${data.inspector.characters.length})`} icon={<BookOpenText className="h-4 w-4" />}>
            <InlineNotice show={Boolean(sync.notice)} visibleClassName="mb-3">{sync.notice}</InlineNotice>
            {sync.fallbackPrompt ? <div className="mb-3"><GptFallbackPrompt prompt={sync.fallbackPrompt} onClose={() => sync.setFallbackPrompt("")} /></div> : null}
            <input
              value={characterQuery}
              onChange={(event) => {
                setCharacterQuery(event.target.value);
                setVisibleCount(50);
              }} placeholder={t("Tìm nhân vật…", "Search characters…")} className="sticky top-0 z-20 mb-4 w-full rounded-md border border-slate-700 bg-slate-950 min-h-11 px-4 py-2.5 text-base outline-none sm:text-sm transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
            {characters.length ? (
              <div className="max-h-[40dvh] overflow-auto border-y border-border sm:max-h-[52vh] xl:max-h-[66vh]">
                {characters.slice(0, visibleCount).map((row, index) => <CharacterCard key={textOf(row, "id") || `${textOf(row, "name")}-${index}`} row={row} selected={selectedCharacter === row} onSelect={() => selectCharacter(row)} onOpen={openCharacterSource} onSync={(name) => void sync.syncOne(name)} syncing={sync.syncingName === (textOf(row,"name") || "Nhân vật chưa đặt tên")} />)}
                {characters.length > visibleCount && (
                  <button type="button" onClick={() => setVisibleCount((value) => value + 50)} className="min-h-11 w-full px-3 text-sm font-medium text-jade hover:bg-jade/[.06]">
                    {t(`Hiện thêm (còn ${characters.length - visibleCount})`, `Show more (${characters.length - visibleCount} left)`)}
                  </button>
                )}
              </div>
            ) : (
              <EmptyState title={t("Chưa có trạng thái nhân vật", "No character state yet")} text={t("NovelOS không tự cập nhật toàn bộ nhân vật để tránh tốn điểm AI. Đồng bộ nguồn trước, rồi bấm nút cập nhật trên từng nhân vật cần làm mới.", "NovelOS does not refresh every character automatically, to avoid wasting AI credits. Sync the source first, then refresh the characters you need.")} />
            )}
          </Panel>
      </div>
      <StudioSecondaryDrawer
        open={detailOpen}
        wide
        title={detailMode === "projection" && selectedCharacter ? (textOf(selectedCharacter, "name") || t("Chi tiết nhân vật", "Character detail")) : t("Hồ sơ nhân vật", "Character profile")}
        onClose={() => setDetailOpen(false)}
      >
          {detailMode === "projection" && selectedCharacter ? (
            <CharacterProjectionInspector data={data} character={selectedCharacter} onOpenSource={openCharacterSource} />
          ) : (
            <>
              {preview ? <FilePreviewBlock preview={preview} /> : (
                <div className="grid gap-3">
                  <FlowRow label={t("Tàng Thư Các hiện có", "In the Library Pavilion")} text={t(`${data.source.fileCount} tệp nguồn · ${data.source.sectionCount} phân đoạn. Chọn một nhân vật để xem bản chiếu hiện tại và lịch sử trạng thái theo chương.`, `${data.source.fileCount} source files · ${data.source.sectionCount} sections. Select a character to inspect the Current Projection and chapter-by-chapter state history.`)} />
                  <FlowRow label={t("Trạng thái chính văn", "Manuscript state")} text={t(`Hiện đã chốt đến Chương ${Number(currentState.lastCompletedChapter ?? 0)}. Nếu chưa chốt chương nào thì giá trị 0 là bình thường.`, `Settled through Chapter ${Number(currentState.lastCompletedChapter ?? 0)}. A value of 0 is normal when no chapter has been settled yet.`)} />
                </div>
              )}
            </>
          )}
      </StudioSecondaryDrawer>
    </div>
  );
}
