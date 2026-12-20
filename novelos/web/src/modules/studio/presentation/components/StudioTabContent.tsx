import { lazy, Suspense, type ReactNode } from "react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActiveStoryStateBanner } from "@/modules/authoring/presentation/components/ActiveStoryStateBanner";
import { AuthorEditorTab } from "@/modules/authoring/presentation/pages/AuthorEditorTab";

import { reviewCloudProjectId } from "@/modules/reviews/domain/review-project-id.mjs";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

// Heavy tabs load on first open; the chapter editor stays eager.
const PublishingTab = lazy(() => import("@/modules/publishing/presentation/pages/PublishingTab").then((module) => ({ default: module.PublishingTab })));
const ReviewInboxPage = lazy(() => import("@/modules/reviews/presentation/pages/ReviewInboxPage").then((module) => ({ default: module.ReviewInboxPage })));
const ResponsiveArtifactBrowser = lazy(() => import("@/modules/studio/presentation/components/ResponsiveArtifactBrowser").then((module) => ({ default: module.ResponsiveArtifactBrowser })));
const AuditTab = lazy(() => import("@/modules/studio/presentation/components/tabs/AuditTab").then((module) => ({ default: module.AuditTab })));
const AiConfigTab = lazy(() => import("@/modules/studio/presentation/components/tabs/AiConfigTab").then((module) => ({ default: module.AiConfigTab })));
const CanonTab = lazy(() => import("@/modules/studio/presentation/components/tabs/CanonTab").then((module) => ({ default: module.CanonTab })));
const CodexJobsTab = lazy(() => import("@/modules/studio/presentation/components/tabs/CodexJobsTab").then((module) => ({ default: module.CodexJobsTab })));
const ChapterListTab = lazy(() => import("@/modules/studio/presentation/components/tabs/ChapterListTab").then((module) => ({ default: module.ChapterListTab })));
const ForeshadowingTab = lazy(() => import("@/modules/studio/presentation/components/tabs/ForeshadowingTab").then((module) => ({ default: module.ForeshadowingTab })));
const IdeasTab = lazy(() => import("@/modules/studio/presentation/components/tabs/IdeasTab").then((module) => ({ default: module.IdeasTab })));
const OutlineTab = lazy(() => import("@/modules/studio/presentation/components/tabs/OutlineTab").then((module) => ({ default: module.OutlineTab })));
const StatisticsTab = lazy(() => import("@/modules/studio/presentation/components/tabs/StatisticsTab").then((module) => ({ default: module.StatisticsTab })));
const RawReviewTab = lazy(() => import("@/modules/studio/presentation/components/tabs/RawReviewTab").then((module) => ({ default: module.RawReviewTab })));
const SettingsTab = lazy(() => import("@/modules/studio/presentation/components/tabs/SettingsTab").then((module) => ({ default: module.SettingsTab })));
const StructureHealthTab = lazy(() => import("@/modules/studio/presentation/components/tabs/StructureHealthTab").then((module) => ({ default: module.StructureHealthTab })));
const SourceTab = lazy(() => import("@/modules/studio/presentation/components/tabs/SourceTab").then((module) => ({ default: module.SourceTab })));
const TimelineTab = lazy(() => import("@/modules/studio/presentation/components/tabs/TimelineTab").then((module) => ({ default: module.TimelineTab })));
const WorldHistoryTab = lazy(() => import("@/modules/studio/presentation/components/tabs/WorldHistoryTab").then((module) => ({ default: module.WorldHistoryTab })));

type StudioContentTab = Exclude<StudioTab, "overview" | "sync">;

export function StudioTabContent({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const { data, tab, preview, busy, openFile } = studio;
  if (!data) return null;

  if (tab === "overview" || tab === "sync") return null;
  const views = {
    editor: () => (
      <div className="min-w-0">
        <ActiveStoryStateBanner data={data} />
        <AuthorEditorTab studio={studio} />
      </div>
    ),
    publishing: () => <PublishingTab studio={studio} />,
    source: () => <SourceTab studio={studio} />,
    style: () => <SourceTab studio={studio} styleOnly />,
    outline: () => <OutlineTab studio={studio} />,
    ideas: () => <IdeasTab studio={studio} />,
    library: () => <SourceTab studio={studio} libraryOnly />,
    reviews: () => (
      <ReviewInboxPage
        projectId={reviewCloudProjectId(data.cloudSync.remoteProjectId)}
        localSyncStatus={data.cloudSync}
        onOpenSync={() => studio.setTab("sync")}
      />
    ),
    plans: () => <ChapterListTab studio={studio} />,
    raw: () => <RawReviewTab studio={studio} />,
    drafts: () => (
      <div className="grid gap-4">
        <EditorialPageHeader
          compact
          eyebrow={t("Duyệt bản thảo · Dòng kế thừa", "Review · Lineage")}
          title={t("Lịch sử phiên bản", "Version history")}
          description={t(
            "Đọc Bản nháp và Bản sẵn sàng theo nguồn gốc; chỉ phiên bản được tác giả kích hoạt mới trở thành bản hiện hành.",
            "Inspect Draft and Ready provenance; only a version activated by the author becomes current.",
          )}
        />
        <ResponsiveArtifactBrowser
          title={`${t("Bản nháp / Bản sẵn sàng đọc", "Draft / Ready for read")} (${data.artifacts.drafts.length} / ${data.artifacts.ready.length})`}
          files={[...data.artifacts.drafts, ...data.artifacts.ready]}
          preview={preview}
          busy={busy === "read"}
          empty={t(
            "Chưa có Bản nháp hoặc Bản sẵn sàng đọc. Bản thô được quản lý riêng và không đưa thẳng lên web.",
            "No Draft or Ready-for-read version yet. Raw output is managed separately and is never published directly.",
          )}
          onOpen={(row) => void openFile(row, "drafts")}
        />
      </div>
    ),
    audits: () => <AuditTab studio={studio} />,
    structure: () => <StructureHealthTab studio={studio} />,
    state: () => <CanonTab studio={studio} />,
    worldHistory: () => <WorldHistoryTab studio={studio} />,
    timeline: () => <TimelineTab studio={studio} />,
    foreshadowing: () => <ForeshadowingTab studio={studio} />,
    codex: () => <CodexJobsTab studio={studio} />,
    patches: () => (
      <ResponsiveArtifactBrowser
        title={`${t("Duyệt bản vá", "Patch review")} (${data.artifacts.patches.length})`}
        files={data.artifacts.patches}
        preview={preview}
        busy={busy === "read"}
        empty={t(
          "Chưa có bản vá chờ duyệt. Việc áp dụng bản vá vẫn cần phê duyệt rõ ràng; Ollama không được tự áp dụng.",
          "No patches are waiting for review. Applying a patch still requires explicit approval; Ollama cannot apply patches automatically.",
        )}
        onOpen={(row) => void openFile(row, "patches")}
      />
    ),
    statistics: () => <StatisticsTab studio={studio} />,
    aiConfig: () => <AiConfigTab studio={studio} />,
    settings: () => <SettingsTab studio={studio} />,
  } satisfies Record<StudioContentTab, () => ReactNode>;
  if (!Object.prototype.hasOwnProperty.call(views, tab)) return null;
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6 text-sm text-muted-foreground">
          {t("Đang mở mục này…", "Opening this section…")}
        </p>
      }
    >
      {views[tab]()}
    </Suspense>
  );
}
