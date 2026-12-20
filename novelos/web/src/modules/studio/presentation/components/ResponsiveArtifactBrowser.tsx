import { ArrowLeft, FileSearch, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import type { FilePreview, ProjectFileEntry } from "@/modules/studio/domain/studio.types";
import { ArtifactList, EmptyState, FilePreviewBlock, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";

export function ResponsiveArtifactBrowser({
  title,
  files,
  preview,
  busy,
  empty,
  onOpen,
}: {
  title: string;
  files: ProjectFileEntry[];
  preview: FilePreview | null;
  busy: boolean;
  empty: string;
  onOpen: (file: ProjectFileEntry) => void;
}) {
  const { t } = useUiLanguage();
  const [mobileDetailOpen, setMobileDetailOpen] = useMobileDetailState();
  const [visibleCount, setVisibleCount] = useState(50);
  return (
    <div className={`grid gap-3 ${files.length || preview ? "lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]" : ""} xl:gap-4`}>
      <div className={mobileDetailOpen ? "hidden lg:block" : "block"}>
        <Panel title={title} icon={<FileText className="h-4 w-4" />}>
          <div className="max-h-[36dvh] overflow-auto sm:max-h-[48vh] lg:max-h-none">
            {busy && !files.length
              ? <p role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("Đang tải danh sách phiên bản…", "Loading versions…")}</p>
              : files.length
              ? <><ArtifactList files={files.slice(0, visibleCount)} active={preview?.path ?? null} onOpen={(file) => { setMobileDetailOpen(true); onOpen(file); }} />{files.length > visibleCount ? <button type="button" onClick={() => setVisibleCount((count) => count + 50)} className="author-btn-secondary mt-3 w-full">{t("Hiện thêm", "Show more")}</button> : null}</>
              : <EmptyState title={t("Chưa có dữ liệu", "No data yet")} text={empty} />}
          </div>
        </Panel>
      </div>
      <div className={files.length || preview ? (mobileDetailOpen ? "block" : "hidden lg:block") : "hidden"}>
        <button type="button" onClick={() => setMobileDetailOpen(false)} className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
          <ArrowLeft className="h-3.5 w-3.5" /> {t("Quay lại danh sách", "Back to list")}
        </button>
        <Panel
          title={t("Nội dung", "Content")}
          icon={busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSearch className="h-4 w-4" />}
        >
          <div className="max-h-[48dvh] overflow-auto lg:max-h-none">
            {preview
              ? <FilePreviewBlock preview={preview} />
              : <p className="text-sm text-slate-500">{t("Chọn một mục trong danh sách để xem nội dung.", "Select an item from the list to read it.")}</p>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
