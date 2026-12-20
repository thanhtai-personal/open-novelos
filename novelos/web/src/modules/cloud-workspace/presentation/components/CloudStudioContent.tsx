import { lazy, Suspense, type ReactNode } from "react";
import { BarChart3, Cloud, Database, Settings, Sparkles } from "lucide-react";
import { cloudStudioCapability } from "@/modules/cloud-workspace/domain/cloud-studio-capabilities.mjs";
import { resourceExplorerEnabled } from "@/modules/cloud-workspace/domain/resource-explorer-config";
import { buildUnifiedCloudStoryGraph } from "@/modules/cloud-workspace/domain/cloud-story-graph-projection.mjs";

import { CloudLocalPermissionPanel } from "@/modules/cloud-workspace/presentation/components/CloudLocalPermissionPanel";
import { CloudRecordEditor } from "@/modules/cloud-workspace/presentation/components/CloudRecordEditor";
import { CloudLinkedContextInspector } from "@/modules/cloud-workspace/presentation/components/CloudLinkedContextInspector";
import { ResourceExplorerLinks } from "@/modules/cloud-workspace/presentation/components/ResourceExplorerLinks";

import { CloudBoundStorageSyncLinks } from "@/modules/cloud-workspace/presentation/components/CloudBoundStorageSyncLinks";
import { canCreateCloudRecord } from "@/modules/cloud-workspace/domain/cloud-record-create.mjs";

import { CloudAuthorHome } from "@/modules/cloud-workspace/presentation/components/CloudAuthorHome";

import { publicChaptersFromCloudRecords } from "@/modules/publishing/domain/public-story-snapshot";

import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { formatUiNumber } from "@/shared/i18n/formatters";
import { LoadingView } from "@/shared/presentation/LoadingView";

type Controller = ReturnType<typeof useCloudWorkspaceController>;

// Heavy surfaces load on first open; chapter record editor stays eager.
const AiCreditsPanel = lazy(() => import("@/modules/ai-credits/presentation/components/AiCreditsPanel").then((module) => ({ default: module.AiCreditsPanel })));
const AiProjectCredentialSettings = lazy(() => import("@/modules/ai-credits/presentation/components/AiProjectCredentialSettings").then((module) => ({ default: module.AiProjectCredentialSettings })));
const CloudStoryGraphView = lazy(() => import("@/modules/cloud-workspace/presentation/components/CloudStoryGraphView").then((module) => ({ default: module.CloudStoryGraphView })));
const CloudChapterTimelineView = lazy(() => import("@/modules/cloud-workspace/presentation/components/CloudChapterTimelineView").then((module) => ({ default: module.CloudChapterTimelineView })));
const CloudPagedChapterTimelineView = lazy(() => import("@/modules/cloud-workspace/presentation/components/CloudPagedChapterTimelineView").then((module) => ({ default: module.CloudPagedChapterTimelineView })));
const PublicStoryPublicationPanel = lazy(() => import("@/modules/publishing/presentation/components/PublicStoryPublicationPanel").then((module) => ({ default: module.PublicStoryPublicationPanel })));
const ReviewInboxPage = lazy(() => import("@/modules/reviews/presentation/pages/ReviewInboxPage").then((module) => ({ default: module.ReviewInboxPage })));
const WorkspaceSyncPage = lazy(() => import("@/modules/workspace-sync/presentation/pages/WorkspaceSyncPage").then((module) => ({ default: module.WorkspaceSyncPage })));
const ProjectToolsDirectory = lazy(() => import("@/modules/studio/presentation/components/ProjectToolsDirectory").then((module) => ({ default: module.ProjectToolsDirectory })));
const CHAPTER_RECORD_TABS = new Set<StudioTab>(["editor", "plans", "raw", "drafts"]);

export function CloudStudioContent({ tab, cloud, reviewId, onSelectTab, onOpenReview, onUnsavedChange }: { tab: StudioTab; cloud: Controller; reviewId?: string; onSelectTab: (tab: StudioTab, selectedResourceId?: string) => void; onOpenReview?: (reviewId: string) => void; onUnsavedChange: (dirty: boolean) => void }) {
  const { t } = useUiLanguage();
  const capability = cloudStudioCapability(tab);
  if (tab === "overview") return cloud.project ? <CloudAuthorHome cloud={cloud} onSelectTab={onSelectTab}
    onOpenRecord={(syncId) => { cloud.select(syncId); onSelectTab("source", syncId); }} /> : null;
  if (capability.kind === "workspace-sync") return cloud.project ? <LazySurface><WorkspaceSyncPage requestedCloudProjectId={cloud.project.id} requestedLocalWorkspaceId={cloud.localProject?.workspaceId} requestedLocalProjectId={cloud.localProject?.projectId} embedded /></LazySurface> : null;
  if (capability.kind === "cloud-review") return cloud.project ? <LazySurface><ReviewInboxPage projectId={cloud.project.id} initialSelectedId={reviewId} localSourceConnected={Boolean(cloud.activeLocalWorkspace)} onOpenSync={() => onSelectTab("sync")} /></LazySurface> : null;
  if (capability.kind === "local-permission") { const copy = localPermissionCopy(tab, t); return <CloudLocalPermissionPanel title={copy.title} description={copy.description} busy={cloud.localRequesting} error={cloud.localError} localHref={cloud.localEditHref} localAccessAction={cloud.localAccessAction} rememberedWorkspaceName={cloud.activeLocalWorkspace?.manifest.name ?? cloud.rememberedLocal?.name} onRequest={() => void cloud.requestLocalAccess()} />; }
  if (capability.kind === "cloud-graph") { if (cloud.contentLoading) return <CloudContentLoader />; return <LazySurface><CloudStoryGraphView cloud={cloud} tab={tab} onOpenReview={onOpenReview} onUnsavedChange={onUnsavedChange} onSelectTab={onSelectTab} /></LazySurface>; }
  if (tab === "aiConfig") return <CloudAiConfig cloud={cloud} />;
  if (tab === "settings") return <CloudSettings cloud={cloud} onSelectTab={onSelectTab} />;
  if (tab === "statistics" || tab === "structure") { if (cloud.contentLoading) return <CloudContentLoader />; return <CloudSummary cloud={cloud} structure={tab === "structure"} />; }
  if (tab === "timeline") {
    if (cloud.dataSource === "local") {
      if (cloud.contentLoading) return <CloudContentLoader />;
      return <LazySurface><CloudChapterTimelineView view={cloud.view} onOpenRecord={(syncId) => { cloud.select(syncId); onSelectTab("source", syncId); }} /></LazySurface>;
    }
    return cloud.project ? <LazySurface><CloudPagedChapterTimelineView projectId={cloud.project.id} userId={cloud.session?.userId ?? null}
      onOpenRecord={(syncId) => { cloud.select(syncId); onSelectTab("source", syncId); }} /></LazySurface> : <CloudContentLoader />;
  }
  if (cloud.contentLoading) return <CloudContentLoader />;
  if (cloud.error) return <p role="alert" className="xianxia-panel p-6 text-sm text-amber-200">{cloud.error}</p>;
  const copy = tab === "library"
    ? { title: t("Thư viện", "Library"), empty: t("Chưa có mô-típ hoặc ý tưởng trong dự án.", "No motifs or ideas in this project."), description: t("Ý tưởng và mô-típ để dùng lại khi sáng tác. Tài liệu gốc của truyện nằm ở Nguồn tư liệu, không ở đây.", "Ideas and motifs to reuse while writing. The story's source documents live under Source material, not here.") }
    : recordTabCopy(tab, t);
  if (tab === "publishing" && cloud.project) return <LazySurface><PublicStoryPublicationPanel cloudProjectId={cloud.project.id} projectName={cloud.project.name} cloudPaged={cloud.dataSource === "cloud"} chapters={cloud.dataSource === "local" ? publicChaptersFromCloudRecords(cloud.tabRecords) : undefined} /></LazySurface>;
  const chapterRows = tab === "editor" || tab === "drafts" ? cloud.tabRecords : [];
  const approvedManuscripts = chapterRows.filter((record) =>
    record.subtype === "CHAPTER" && record.status === "APPROVED");
  const currentPlanSize = approvedManuscripts.length
    ? buildUnifiedCloudStoryGraph(null, cloud.view?.records ?? [])?.linkedLists.chapterPlan?.nodeCount ?? 0
    : 0;
  return <>
    {cloud.view && approvedManuscripts.length > 0 && currentPlanSize === 0 ? (
      <p role="status" className="rounded-md border border-amber-300/30 bg-amber-300/5 px-3 py-2 text-xs leading-5 text-amber-100">
        {t(
          `Đang có ${approvedManuscripts.length} bản thảo chương đã duyệt được lưu trong lịch sử Cloud, nhưng danh sách chương hiện hành chưa có chương nào. Các bản thảo chưa bị xóa; chúng không phải chapter map hiện hành.`,
          `${approvedManuscripts.length} approved chapter manuscripts remain in Cloud history, but the current chapter plan is empty. These manuscripts were not deleted and are not a current chapter map.`,
        )}
      </p>
    ) : null}
    {copy.description ? <p className="mb-3 max-w-3xl text-xs leading-5 text-muted-foreground">{copy.description}</p> : null}
    <CloudRecordEditor cloud={cloud} title={copy.title} empty={copy.empty} localActionLabel={copy.localActionLabel} chapterListMode={CHAPTER_RECORD_TABS.has(tab)} explorerTab={resourceExplorerEnabled && (tab === "source" || tab === "style" || tab === "state" || tab === "worldHistory" || tab === "library") ? tab : undefined} resourcePickerContext={resourceExplorerEnabled && tab === "editor" && cloud.dataSource === "cloud" && cloud.project ? { projectId: cloud.project.id, userId: cloud.session?.userId ?? null } : undefined} onCreate={cloud.dataSource === "cloud" && canCreateCloudRecord(tab) ? cloud.createCloudRecord : undefined} libraryCreate={tab === "library"} onUnsavedChange={onUnsavedChange} onNavigateToTab={onSelectTab} renderLinkedContext={(record) => resourceExplorerEnabled && ["source", "style", "state", "worldHistory", "library"].includes(tab) ? <ResourceExplorerLinks cloud={cloud} record={record} /> : <CloudLinkedContextInspector cloud={cloud} record={record} />} />
  </>;
}

function CloudSettings({ cloud, onSelectTab }: { cloud: Controller; onSelectTab: (tab: StudioTab) => void }) {
  const { t } = useUiLanguage();
  if (!cloud.project) return null;
  const project = cloud.project;
  const fields = [
    [t("Nguồn dữ liệu", "Data source"), cloud.dataSource === "local" ? t("Không gian làm việc cục bộ", "Local Workspace") : "NovelOS Cloud"],
    [t("Trạng thái", "Status"), localizeUiEnum(project.status, t)],
  ];
  const technicalFields = [
    [t("Mã dự án", "Project ID"), project.id],
    [t("Tên định danh", "Slug"), project.slug],
    [t("Phiên bản tri thức", "Knowledge version"), String(project.knowledgeVersion)],
    [t("Bản sửa đổi", "Revision"), String(project.revision)],
  ];
  return (
    <div className="grid gap-4">
      <LazySurface><ProjectToolsDirectory onSelectTab={onSelectTab}
        integrations={<CloudBoundStorageSyncLinks projectId={project.id} />} /></LazySurface>
      <div id="project-settings-details" className="scroll-mt-20" />
      <header className="xianxia-panel flex items-center gap-4 p-4 sm:p-5">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-indigo-ink/30 bg-gradient-to-br from-indigo-ink/20 to-primary/10">
          <Settings className="h-5 w-5 text-indigo-ink" />
        </div>
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.015em]">{t("Thiết lập và thông tin dự án", "Project settings and information")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t("Thông tin dự án được đọc trực tiếp từ đám mây. Thao tác đồng bộ, AI và phát hành có màn hình riêng.", "Project details come directly from Cloud. Sync, AI and publishing live on separate screens.")}</p>
        </div>
      </header>
      <section className="xianxia-panel grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl border border-border bg-secondary/50 p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
            <div className="mt-1.5 break-all text-sm font-medium text-foreground">{value}</div>
          </div>
        ))}
      </section>
      <details className="xianxia-panel p-4 sm:p-5">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground">
          {t("Chi tiết kỹ thuật", "Technical details")}
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {technicalFields.map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-xl border border-border bg-secondary/50 p-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
              <div className="mt-1.5 break-all text-sm font-medium text-foreground">{value}</div>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function CloudAiConfig({ cloud }: { cloud: Controller }) { const { t } = useUiLanguage(); if (!cloud.project) return null; const project = cloud.project; return <div className="grid gap-4"><header className="xianxia-panel flex items-center gap-4 p-4 sm:p-5"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-indigo-ink/30 bg-gradient-to-br from-indigo-ink/20 to-primary/10"><Sparkles className="h-5 w-5 text-indigo-ink" /></div><div><h2 className="text-lg font-semibold tracking-[-0.015em]">{t("Cấu hình AI", "AI configuration")}</h2><p className="mt-1 text-xs text-muted-foreground">{t("Quản lý điểm AI và quyền truy cập môi trường AI của dự án trên đám mây này.", "Manage AI credits and AI runtime access for this Cloud project.")}</p></div></header><LazySurface><AiProjectCredentialSettings projectId={project.id} localProjectId={cloud.localProject?.projectId ?? cloud.activeLocalWorkspace?.handle.name} /><AiCreditsPanel projectId={project.id} /></LazySurface><CloudLocalPermissionPanel compact title={t("AI, Ollama và cấu hình vận hành", "AI, Ollama, and runtime settings")} description={t("Các thiết lập hệ thống tệp và môi trường chạy dùng nguồn cục bộ đã kết nối; nếu trình duyệt thu hồi quyền, NovelOS sẽ khôi phục đúng thư mục đã lưu.", "Filesystem and runtime settings use the connected Local source; if the browser revokes access, NovelOS restores the saved folder.")} busy={cloud.localRequesting} error={cloud.localError} localHref={cloud.localEditHref} localAccessAction={cloud.localAccessAction} rememberedWorkspaceName={cloud.activeLocalWorkspace?.manifest.name ?? cloud.rememberedLocal?.name} onRequest={() => void cloud.requestLocalAccess()} /></div>; }
function CloudSummary({ cloud, structure }: { cloud: Controller; structure: boolean }) {
  const { language, t } = useUiLanguage();
  const stats = cloud.dataSource === "local" && cloud.view
    ? { totalRecords: cloud.view.totalRecords, groups: cloud.view.groups }
    : cloud.recordStats;
  if (!stats) return <div className="author-empty" role="status">{t("Chưa có số liệu cho truyện này. Số liệu sẽ hiện khi truyện có nội dung và đã đồng bộ xong.", "No figures for this story yet. They appear once the story has content and has finished syncing.")}</div>;
  return <div className="grid gap-4">
    <header className="xianxia-panel flex items-center gap-3 p-4 sm:p-5">
      <div className="grid h-11 w-11 place-items-center rounded-lg border border-jade/20 bg-jade/10">
        {structure ? <Database className="h-5 w-5 text-jade" /> : <BarChart3 className="h-5 w-5 text-jade" />}
      </div>
      <div>
        <h2 className="font-semibold">{structure ? t("Sức khỏe dữ liệu", "Data health") : t("Thống kê dự án", "Project statistics")}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{formatUiNumber(stats.totalRecords, language)} {t("bản ghi trong truyện", "records in this story")}</p>
      </div>
    </header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.groups.map((group) => (
        <article key={group.recordType} className="xianxia-panel p-4">
          <div className="flex items-center justify-between">
            <Cloud className="h-4 w-4 text-indigo-200" />
            <span className="text-2xl font-semibold tabular-nums text-foreground">{formatUiNumber(group.count, language)}</span>
          </div>
          <div className="mt-3 text-xs font-medium tracking-wide text-muted-foreground">{localizeUiEnum(group.recordType, t)}</div>
        </article>
      ))}
    </section>
    {structure && <CloudLocalPermissionPanel compact
      title={t("Kiểm tra cấu trúc nâng cao", "Advanced structure checks")}
      description={t("Các phép kiểm tra cần đồ thị hoặc môi trường chạy cục bộ sẽ dùng nguồn đã kết nối.", "Checks requiring the Local graph/runtime use the connected source when run.")}
      busy={cloud.localRequesting} error={cloud.localError} localHref={cloud.localEditHref}
      localAccessAction={cloud.localAccessAction}
      rememberedWorkspaceName={cloud.activeLocalWorkspace?.manifest.name ?? cloud.rememberedLocal?.name}
      onRequest={() => void cloud.requestLocalAccess()}
    />}
  </div>;
}
function LazySurface({ children }: { children: ReactNode }) {
  return <Suspense fallback={<CloudContentLoader />}>{children}</Suspense>;
}
function CloudContentLoader() { const { t } = useUiLanguage(); return <LoadingView className="min-h-[22rem] rounded-xl border border-border bg-card/70" message={t("Đang tải dữ liệu cần cho màn hình này…", "Loading data needed for this screen…")} />; }
function localPermissionCopy(tab: StudioTab, t: (vi: string, en: string) => string) { if (tab === "codex") return { title: t("Tác vụ Codex", "Codex jobs"), description: t("Tác vụ Codex thao tác trên nguồn thuộc hệ thống tệp đã kết nối. Trình duyệt chỉ có thể yêu cầu xác nhận lại quyền khi tác vụ bắt đầu.", "Codex jobs use the connected filesystem source. The browser may only ask to reconfirm access when a job starts.") }; return { title: t("Duyệt bản vá", "Patch review"), description: t("Bản vá áp dụng lên nguồn cục bộ đã kết nối; dữ liệu đám mây chỉ thay đổi sau lần đồng bộ chủ động.", "Patches apply to the connected Local source; Cloud changes only after an explicit Sync.") }; }
function recordTabCopy(tab: StudioTab, t: (vi: string, en: string) => string) { const rows: Partial<Record<StudioTab, { title: string; empty: string; localActionLabel?: string; description?: string }>> = { editor: { title: t("Soạn thảo chương", "Chapter editor"), empty: t("Đám mây chưa có bản ghi chương.", "Cloud has no chapter records."), localActionLabel: t("Dùng AI / Ollama", "Use AI / Ollama") }, outline: { title: t("Dàn ý", "Outline"), empty: t("Đám mây chưa có dàn ý.", "Cloud has no outlines.") }, ideas: { title: t("Ý tưởng truyện", "Story ideas"), empty: t("Đám mây chưa có ý tưởng.", "Cloud has no ideas.") }, plans: { title: t("Danh sách chương", "Chapter list"), empty: t("Đám mây chưa có danh sách chương.", "Cloud has no chapter list.") }, raw: { title: t("Kho bản thô", "Raw archive"), empty: t("Đám mây chưa có chương ở trạng thái Bản thô.", "Cloud has no Raw chapters.") }, drafts: { title: t("Bản đang sửa / Bản đã duyệt", "Author edit / Approved"), empty: t("Chưa có chương đang sửa hay đã duyệt nào. Bản thô nằm ở kho bản thô riêng; bản độc giả nằm ở Phát hành.", "No chapter being edited or approved yet. Raw drafts live in their own archive; reader versions live under Publishing.") }, publishing: { title: t("Phát hành đa kênh", "Multi-channel publishing"), empty: t("Đám mây chưa có chương đã duyệt để phát hành.", "Cloud has no Approved chapters to publish."), localActionLabel: t("Mở quy trình phát hành", "Open publishing workflow") }, source: { title: t("Nguồn tư liệu", "Source material"), empty: t("Chưa có nguồn tư liệu nào trong truyện này.", "No source material in this story yet."), description: t("Mọi tài liệu gốc của truyện: hồ sơ, ghi chú và tài liệu tham khảo đưa vào để AI và tác giả tra cứu. Ý tưởng/mô-típ dùng lại nằm ở Thư viện.", "All of the story's source documents: profiles, notes and references for you and the AI to consult. Reusable ideas and motifs live in the Library.") }, style: { title: t("Phong cách", "Style"), empty: t("Đám mây chưa có hồ sơ sáng tác.", "Cloud has no writing profile."), description: t("Hồ sơ phong cách và quy tắc viết mà AI phải theo khi soạn chương — không phải tư liệu tra cứu (xem Nguồn tư liệu).", "Style profiles and writing rules the AI must follow when drafting chapters — not reference material (see Source material).") }, audits: { title: t("Kiểm tra", "Audits"), empty: t("Đám mây chưa có báo cáo kiểm tra.", "Cloud has no audit reports.") }, state: { title: t("Tàng Thư Các", "Library Pavilion"), empty: t("Tàng Thư Các chưa có bản ghi nào. Nhân vật, thế lực và địa điểm đã duyệt sẽ hiện ở đây.", "The Library Pavilion has no records yet. Approved characters, factions, and places will appear here.") }, worldHistory: { title: t("Thế giới", "World"), empty: t("Chưa có bản ghi thế giới nào. Nhân vật và bối cảnh đã duyệt sẽ hiện ở đây.", "No world records yet. Approved characters and settings will appear here."), description: t("Nhân vật, địa điểm và bối cảnh của truyện. Bấm chip Nhân vật để chỉ xem hồ sơ nhân vật.", "The story's characters, places and settings. Use the Characters chip to see character profiles only.") }, timeline: { title: t("Dòng thời gian", "Timeline"), empty: t("Đám mây chưa có dòng thời gian.", "Cloud has no timeline.") }, foreshadowing: { title: t("Phục bút", "Foreshadowing"), empty: t("Đám mây chưa có bản ghi phục bút.", "Cloud has no foreshadowing records.") } }; return rows[tab] ?? { title: tab, empty: t("Chưa có dữ liệu đám mây phù hợp.", "No matching Cloud data.") }; }
