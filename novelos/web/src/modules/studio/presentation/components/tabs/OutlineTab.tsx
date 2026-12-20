import { BarChart3, Bot, CheckCircle2, GitBranch, MoreHorizontal, Plus, Square, WandSparkles } from "lucide-react";
import { useState } from "react";
import { OutlineChapterWorkflowHeader } from "@/modules/studio/presentation/components/outline/OutlineChapterWorkflowHeader";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { InstructionView } from "@/shared/presentation/InstructionView";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useOutlineAiActions } from "@/modules/studio/presentation/hooks/useOutlineAiActions";
import { useOutlineGraphView } from "@/modules/studio/presentation/hooks/useOutlineGraphView";
import { useStoryGraphCreateDrawer } from "@/modules/studio/presentation/hooks/useStoryGraphCreateDrawer";
import { MiniMetric } from "@/modules/studio/presentation/components/atoms/MiniMetric";
import {
  OutlineHierarchyList,
  StoryGraphCanvas,
  StoryGraphFilterBar,
  StoryGraphList,
} from "@/modules/studio/presentation/components/StoryGraphExplorer";
import { StoryGraphNodeDrawer } from "@/modules/studio/presentation/components/StoryGraphNodeDrawer";
import { LivingOutlineWorkspace } from "@/modules/studio/presentation/components/outline/LivingOutlineWorkspace";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";
import { StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";

export function OutlineTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const graph = studio.data?.storyGraph;
  const create = useStoryGraphCreateDrawer();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const view = useOutlineGraphView(graph, studio.data?.rawChapters ?? [], studio.data?.story.lastCompletedChapter ?? 0);
  const displayEdges = graph?.edges.filter((edge) => edge.kind !== "source_references") ?? [];
  const ai = useOutlineAiActions({
    projectId: studio.data?.project.id ?? "",
    remoteProjectId: studio.data?.cloudSync.remoteProjectId,
    activeNodeId: view.selection.activeNode?.kind === "outline" ? view.selection.activeId : null,
    allowRoot: view.outlineIds.size === 0,
    aiReady: studio.aiReady,
    reload: studio.reload,
  });
  const activeCanonCount = view.selection.activeId
    ? graph?.edges.filter((edge) => edge.from === view.selection.activeId && edge.kind === "outline_links_canon").length ?? 0
    : 0;

  if (!graph) return null;

  return (
    <div className="grid gap-3">
      <OutlineChapterWorkflowHeader mode="outline" graph={graph} onNavigate={(action) => studio.setTab(action === "write" ? "editor" : action === "chapters" ? "plans" : "outline")} />
      <header className="flex items-center gap-2 border-b border-border pb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-xl font-semibold tracking-[-.02em] text-foreground sm:text-2xl">{t("Dàn ý", "Outline")}</h2>
              <InstructionView
                title={t("Cách đọc dàn ý", "How to read the outline")}
                tooltip={t("Mỗi cục dàn ý có thể là trục chính, giai đoạn, mạch truyện, chuỗi sự kiện, danh sách chương hoặc một cấp tự chọn. Cục nhỏ nằm trong cục lớn; không bắt buộc phải có đủ mọi tầng.", "Each outline node may be a spine, phase, arc, sequence, chapter list, or custom level; the graph preserves parent/child and semantic canon without requiring every level.")}
              >
                <div className="grid gap-3">
                  <p>{t("Cục dàn ý có nhiều mức chi tiết: cục nhỏ thuộc cục lớn hơn, các cục ngang hàng xếp theo thứ tự trong cùng một cấp.", "Outline units can exist at multiple levels. Detail nodes link to their parent; siblings link in order within the same level.")}</p>
                  <p>{t("Mặc định chỉ hiện các cục dàn ý. Chọn một cục để xem thêm cục cha, cục con và các mục liên quan.", "By default the canvas loads outline nodes only. The active outline expands parent/child, sibling, and semantic neighborhood to keep the graph light while preserving context.")}</p>
                  <p>{t("Không bắt buộc phải có đủ mọi tầng. Tác giả có thể viết từ trục chính, mạch truyện, danh sách chương hoặc không có dàn ý; tầng bị thiếu chỉ tạo cảnh báo.", "All levels are optional. Authors may write from a spine, arc, chapter list, or no outline at all; missing levels only produce warnings.")}</p>
                  <p>{t("Bấm một cục để chọn và mở chi tiết. Đóng ngăn chi tiết không làm mất lựa chọn đó.", "Select a node to make it active and open details. Closing the drawer does not clear the active node.")}</p>
                  <p>{t("Khi chọn một cục, các liên kết của nó được nhấn mạnh để thấy rõ nó nối với đâu.", "When a node is selected, related edges are highlighted so source, target, and relationship type remain clear.")}</p>
                </div>
              </InstructionView>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {view.outlineIds.size} {t("cục", "units")} · {view.resolutionSummary.populatedLevels} {t("cấp", "levels")} · {graph.counts.criticalIssues} {t("lỗi", "issues")}
          </p>
        </div>
        <ActionButton icon={<Plus className="h-4 w-4" />} onClick={() => create.beginCreate("outline")}>
          {t("Thêm cục", "Add unit")}
        </ActionButton>
        <button
          type="button"
          aria-label={t("Hành động phụ của dàn ý", "More outline actions")}
          aria-haspopup="dialog"
          onClick={() => setActionsOpen(true)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </header>
      <StudioSecondaryDrawer open={actionsOpen} title={t("Hành động dàn ý", "Outline actions")} onClose={() => setActionsOpen(false)}>
        <div className="grid gap-2">
          <button type="button" onClick={() => { setActionsOpen(false); setAiOpen(true); }} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-left text-sm text-foreground hover:bg-secondary">
            <Bot className="h-4 w-4" />
            {t("Khám phá hướng phát triển bằng AI", "Explore outline directions with AI")}
            {ai.session ? <span className="text-xs text-jade">{t("· đang có phiên", "· session open")}</span> : null}
          </button>
          <button type="button" onClick={() => { setActionsOpen(false); setMetricsOpen(true); }} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-left text-sm text-foreground hover:bg-secondary">
            <BarChart3 className="h-4 w-4" />
            {t("Chỉ số & cấp dàn ý", "Outline metrics & levels")}
          </button>
        </div>
      </StudioSecondaryDrawer>
      <StudioSecondaryDrawer open={metricsOpen} title={t("Chỉ số & cấp dàn ý", "Outline metrics & levels")} subtitle={t("Dàn ý nhiều tầng nối với chương và các mốc trong Tàng Thư Các. Đọc theo cấp bậc, hoặc chuyển sang sơ đồ khi cần đối chiếu liên kết.", "A connected map of multi-level outline nodes, chapters, and Canon anchors. Read it as a hierarchy or switch to the graph when relationships need inspection.")} onClose={() => setMetricsOpen(false)}>
        <div className="grid grid-cols-3 gap-2">
          <MiniMetric label={t("Cục dàn ý", "Outline units")} value={view.outlineIds.size} />
          <MiniMetric label={t("Cấp dàn ý", "Outline levels")} value={view.resolutionSummary.populatedLevels} />
          <MiniMetric label={t("Lỗi", "Issues")} value={graph.counts.criticalIssues} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground" aria-label={t("Số cục theo cấp", "Units by level")}>
          {view.resolutionSummary.counts.map((count, index) => (
            <span key={index} className="rounded border border-border px-1.5 py-0.5">L{index + 1} · {count}</span>
          ))}
          {view.resolutionSummary.extended > 0 ? <span className="rounded border border-border px-1.5 py-0.5">L6+ · {view.resolutionSummary.extended}</span> : null}
          {view.resolutionSummary.unclassified > 0 ? <span className="rounded border border-amber-ink/30 bg-amber-ink/10 px-1.5 py-0.5 text-amber-ink">{t("Chưa gán cấp", "Unclassified")} · {view.resolutionSummary.unclassified}</span> : null}
        </div>
      </StudioSecondaryDrawer>

      <StudioSecondaryDrawer open={aiOpen} wide title={t("Khám phá hướng phát triển bằng AI", "Explore outline directions with AI")} onClose={() => setAiOpen(false)}>
      <section className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground"><GitBranch className="h-4 w-4 text-jade" /> {t("Dàn ý sống · khám phá trước khi ghi nhận", "Living Outline · explore before commit")}</div>
            <div className="mt-1 text-xs text-muted-foreground">
              {t("Cục đang chọn", "Selected unit")} <b className="text-foreground">{view.selection.activeNode?.kind === "outline" ? view.selection.activeNode.label || t("cục chưa đặt tên", "untitled unit") : view.outlineIds.size === 0 ? t("cục gốc mới", "new root unit") : t("chưa chọn", "not selected")}</b>
              {view.selection.activeNode?.kind === "outline" ? <> · {activeCanonCount} {t("mục Tàng Thư Các liên kết · phong cách truyện", "linked canon entries · story style")}</> : null}
            </div>
          </div>
          <InstructionView title={t("Quy trình Dàn ý sống", "Living Outline flow")} tooltip={t("Sinh 3–5 hướng phát triển khác nhau về cấu trúc, chọn một hướng, hoàn thiện dàn ý rồi mới duyệt vào nguồn.", "Generate 3–5 structurally different futures, select one, engineer it, then approve it into source.")}>
            <div className="grid gap-2">
              <p>{t("Bước khám phá dựng trạng thái nhân quả hiện tại và các hướng phát triển đang mở từ vùng quanh cục đang chọn. Mọi phương án đều chưa thành dàn ý chính thức cho tới khi bạn duyệt.", "Explore builds the current causal state and live vectors from the anchor neighborhood. Candidates stay unofficial until you approve them.")}</p>
              <p>{t("Sau khi tác giả chọn, bước Kỹ thuật dàn ý biến đúng hướng đó thành một đề xuất. Chỉ khi duyệt, hệ thống mới kiểm tra độ mới và ghi các cục và liên kết mới vào dàn ý.", "After author selection, Outline Engineering turns that route into a proposal. Approval checks freshness and writes the new units and links into the outline.")}</p>
              <p>{t("Mỗi cục đang chọn có một phiên làm việc riêng, nhờ đó dàn ý dài có thể phát triển theo từng khoảng nhìn mà không phải tải hoặc khóa cứng hàng trăm chương.", "Each selected unit gets its own session, so long outlines can be developed horizon by horizon without loading or freezing hundreds of chapters.")}</p>
            </div>
          </InstructionView>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={ai.instruction}
            onChange={(event) => ai.setInstruction(event.target.value)}
            placeholder={t("Khoảng nhìn, lời hứa với độc giả hoặc hướng cần khám phá...", "Horizon, reader promise, or direction to explore...")}
            className="min-w-[16rem] flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-jade focus-visible:ring-2 focus-visible:ring-jade/30"
          />
          <ActionButton
            variant="ai"
            loading={ai.activeJob?.action === "outline-futures-generate"}
            disabled={Boolean(ai.activeJob) || (view.selection.activeNode?.kind !== "outline" && view.outlineIds.size > 0)}
            icon={<Bot className="h-4 w-4" />}
            onClick={() => void ai.explore()}
          >
            {studio.aiReady ? t("Khám phá 3–5 hướng phát triển", "Explore 3–5 futures") : t("Tạo câu lệnh khám phá", "Create exploration prompt")}
          </ActionButton>
          <ActionButton
            variant="warning"
            loading={ai.activeJob?.action === "outline-future-engineer"}
            disabled={Boolean(ai.activeJob) || !ai.canEngineer}
            icon={<WandSparkles className="h-4 w-4" />}
            onClick={() => void ai.engineer()}
          >
            {studio.aiReady ? t("Hoàn thiện hướng đã chọn", "Engineer selected route") : t("Tạo câu lệnh hoàn thiện dàn ý", "Create engineering prompt")}
          </ActionButton>
          <ActionButton
            variant="success"
            loading={ai.activeJob?.action === "outline-next-approve"}
            disabled={Boolean(ai.activeJob) || !ai.canApprove}
            icon={<CheckCircle2 className="h-4 w-4" />}
            onClick={() => void ai.approve()}
          >
            {studio.aiReady ? t("Duyệt đề xuất vào nguồn", "Approve proposal into source") : t("Tạo câu lệnh thẩm định", "Create review prompt")}
          </ActionButton>
          {ai.activeJob && <ActionButton variant="danger" icon={<Square className="h-3.5 w-3.5" />} onClick={() => void ai.cancel()}>{t("Hủy", "Cancel")}</ActionButton>}
        </div>
        <div aria-live="polite" className="text-xs text-indigo-ink">
          {ai.activeJob
            ? `${ai.activeJob.message} · ${ai.activeJob.stage}`
            : ai.session?.status === "CANDIDATES_READY"
              ? t("Các phương án đã sẵn sàng; hãy so sánh và chọn một hướng phát triển.", "Candidate set is ready; compare and select one future.")
              : ai.session?.status === "ROUTE_SELECTED"
                ? t("Hướng đã chọn chưa thành dàn ý chính thức; chạy bước dựng đề xuất dàn ý để gửi duyệt.", "The selected route is not official yet; build an outline proposal to send for review.")
                : ai.session?.status === "ENGINEERING_REVIEW"
                  ? t("Đề xuất dàn ý đang chờ tác giả duyệt; dàn ý hiện hành chưa thay đổi.", "The outline proposal awaits author approval; the current outline is unchanged.")
                  : ai.session?.status === "APPROVED_TO_SOURCE"
                    ? t("Hướng phát triển đã được duyệt và đưa vào dàn ý hiện hành.", "The route was approved and added to the current outline.")
                    : t("Chọn một cục dàn ý để khám phá hướng phát triển. AI không tự ghi vào Tàng Thư Các hay dàn ý.", "Select an outline unit to explore directions. AI never writes canon or the outline automatically.")}
        </div>
        <InlineNotice show={Boolean(ai.notice)} tone={ai.notice.startsWith("Lỗi:") ? "error" : "neutral"}>{ai.notice}</InlineNotice>
        {ai.fallbackPrompt ? <GptFallbackPrompt prompt={ai.fallbackPrompt} onClose={() => ai.setFallbackPrompt("")} /> : null}
        <AnimatedReveal show={Boolean(ai.session)} visibleClassName="mt-1">
          {ai.session ? <LivingOutlineWorkspace session={ai.session} busy={Boolean(ai.activeJob)} onSelect={(candidateId) => void ai.select(candidateId)} /> : null}
        </AnimatedReveal>
      </section>
      </StudioSecondaryDrawer>

      <StoryGraphFilterBar
        mode={view.mode}
        onModeChange={view.setMode}
        query={view.query}
        onQueryChange={view.setQuery}
        kind={view.kind}
        onKindChange={view.setKind}
        status={view.status}
        onStatusChange={view.setStatus}
        kinds={view.kinds}
        statuses={view.statuses}
        resultCount={view.filteredNodes.length}
      />

      <div className="min-w-0">
        {view.mode === "graph"
          ? <StoryGraphCanvas nodes={view.filteredNodes} edges={displayEdges} selectedId={view.selection.activeId} onSelect={view.selection.activate} preferredOrderIds={view.outlineOrder} layoutMode="outline-groups" />
          : view.kind === "outline"
            ? <OutlineHierarchyList graph={graph} nodes={view.filteredNodes} edges={displayEdges} selectedId={view.selection.activeId} onSelect={view.selection.activate} projectId={studio.data?.cloudSync.remoteProjectId ?? undefined} />
            : <StoryGraphList nodes={view.filteredNodes} edges={displayEdges} selectedId={view.selection.activeId} onSelect={view.selection.activate} preferredOrderIds={view.outlineOrder} />}
      </div>

      {view.mode === "graph" && (
        <section className="grid gap-3 sm:hidden" aria-label={t("Mạch phân nhánh đề cương", "Outline hierarchy")}>
          <h3 className="text-sm font-semibold text-foreground">{t("Mạch phân nhánh đề cương", "Outline hierarchy")}</h3>
          <OutlineHierarchyList graph={graph} nodes={view.filteredNodes} edges={displayEdges} selectedId={view.selection.activeId} onSelect={view.selection.activate} projectId={studio.data?.cloudSync.remoteProjectId ?? undefined} />
        </section>
      )}

      <StoryGraphNodeDrawer
        projectId={studio.data?.project.id ?? ""}
        open={view.selection.drawerOpen || Boolean(create.createKind)}
        node={view.selection.activeNode}
        createKind={create.createKind}
        allNodes={graph.nodes}
        edges={graph.edges}
        reload={studio.reload}
        onClose={() => { create.closeCreate(); view.selection.closeDrawer(); }}
        onSelectNode={view.selection.activate}
        onSelectNodeId={(id) => { create.closeCreate(); view.selection.activateId(id); }}
        onOpenSource={(path) => void studio.openFile({ path }, "source")}
      />
    </div>
  );
}
